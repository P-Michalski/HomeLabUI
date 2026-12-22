// The HomeLabUI agent reports the state of one host (CPU, memory, disks, network, temperatures, systemd units,
// Docker containers, package updates) to HomeLabUI and runs the few actions this host allows.
//
//	homelabui-agent enroll --server https://homelab.lan --code ABCD-1234 [--ca-file ca.crt] [--allow container:*,reboot]
//	homelabui-agent run [--config /etc/homelabui-agent/agent.json]
//	homelabui-agent report       prints one report and exits, to see what would be sent
//	homelabui-agent inventory    prints the inventory: hardware, disks, network cards, packages
//	homelabui-agent check        sends one report, to see whether this program works with the host's settings
//	homelabui-agent allow agent-update    adds permissions to the configuration
//	homelabui-agent version
package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"log"
	"os"
	"os/signal"
	"runtime"
	"syscall"
	"time"
)

// version is set when building: go build -ldflags "-X main.version=1.0.0".
var version = "dev"

func main() {
	log.SetFlags(0)
	if len(os.Args) < 2 {
		usage()
	}
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	switch os.Args[1] {
	case "enroll":
		enroll(ctx, os.Args[2:])
	case "run":
		flags := flag.NewFlagSet("run", flag.ExitOnError)
		path := flags.String("config", DefaultConfigPath, "configuration file")
		_ = flags.Parse(os.Args[2:])
		if err := runAgent(ctx, *path); err != nil {
			var restart *restartError
			if errors.As(err, &restart) {
				log.Printf("starting the updated agent")
				// The same process goes on as the new program. If that fails, systemd starts it again.
				err = syscall.Exec(restart.program, append([]string{restart.program}, os.Args[1:]...), os.Environ())
			}
			log.Fatal(err)
		}
	case "check":
		flags := flag.NewFlagSet("check", flag.ExitOnError)
		path := flags.String("config", DefaultConfigPath, "configuration file")
		_ = flags.Parse(os.Args[2:])
		if err := check(ctx, *path); err != nil {
			log.Fatal(err)
		}
		fmt.Println("HomeLabUI accepted a report")
	case "allow":
		flags := flag.NewFlagSet("allow", flag.ExitOnError)
		path := flags.String("config", DefaultConfigPath, "configuration file")
		_ = flags.Parse(os.Args[2:])
		if err := addPermissions(*path, flags.Arg(0)); err != nil {
			log.Fatal(err)
		}
	case "inventory":
		data, _ := json.MarshalIndent(collectInventory(ctx, virtualization(ctx)), "", "  ")
		fmt.Println(string(data))
	case "report":
		collector := NewCollector(Allow{})
		collector.Collect(ctx)
		time.Sleep(time.Second)
		data, _ := json.MarshalIndent(collector.Collect(ctx), "", "  ")
		fmt.Println(string(data))
	case "version":
		fmt.Println(version)
	default:
		usage()
	}
}

func usage() {
	fmt.Fprintln(os.Stderr, "usage: homelabui-agent enroll|run|report|inventory|check|allow|version (see the comment at the top of main.go)")
	os.Exit(2)
}

// enroll trades the one-time code from HomeLabUI for the agent's own token and writes the configuration.
func enroll(ctx context.Context, args []string) {
	flags := flag.NewFlagSet("enroll", flag.ExitOnError)
	server := flags.String("server", "", "address of HomeLabUI, such as https://homelab.lan")
	code := flags.String("code", "", "one-time code from the Agents page")
	caFile := flags.String("ca-file", "", "certificate authority to trust for HomeLabUI, when its certificate is not publicly trusted")
	allowText := flags.String("allow", "", "actions HomeLabUI may run here, such as service:nginx,container:*,reboot,updates,agent-update")
	path := flags.String("config", DefaultConfigPath, "configuration file to write")
	_ = flags.Parse(args)
	if *server == "" || *code == "" {
		log.Fatal("enroll needs --server and --code")
	}
	allow, err := parseAllow(*allowText)
	if err != nil {
		log.Fatal(err)
	}
	client, err := NewClient(*server, "", *caFile)
	if err != nil {
		log.Fatal(err)
	}
	answer, err := client.Enroll(ctx, enrollRequest{Code: *code, Hostname: hostname(), OS: osName(), Arch: archName(), Version: version})
	if err != nil {
		log.Fatalf("enrolling failed: %v", err)
	}
	config := &Config{Server: *server, Token: answer.Token, CAFile: *caFile, Interval: answer.Interval, Allow: allow}
	if err := saveConfig(*path, config); err != nil {
		log.Fatal(err)
	}
	fmt.Printf("Enrolled as %q; configuration written to %s\n", answer.Name, *path)
}

// check sends one report with the host's settings: the configuration, the certificate and the token all work.
func check(ctx context.Context, path string) error {
	config, err := loadConfig(path)
	if err != nil {
		return err
	}
	client, err := NewClient(config.Server, config.Token, config.CAFile)
	if err != nil {
		return err
	}
	// Two samples, as the processor and network numbers are differences.
	collector := NewCollector(config.Allow)
	collector.Collect(ctx)
	time.Sleep(time.Second)
	_, err = client.Report(ctx, collector.Collect(ctx))
	return err
}

// addPermissions adds to what HomeLabUI may do here; it takes effect when the agent starts again.
func addPermissions(path, text string) error {
	more, err := parseAllow(text)
	if err != nil {
		return err
	}
	config, err := loadConfig(path)
	if err != nil {
		return err
	}
	config.Allow = config.Allow.merge(more)
	return saveConfig(path, config)
}

// restartError ends the agent's loops because its program was replaced.
type restartError struct{ program string }

func (e *restartError) Error() string { return "the agent was updated and has to start again" }

func archName() string {
	return runtime.GOARCH
}

// runAgent reports every interval and, at the same time, waits for commands, until it is stopped.
func runAgent(ctx context.Context, path string) error {
	config, err := loadConfig(path)
	if err != nil {
		return err
	}
	client, err := NewClient(config.Server, config.Token, config.CAFile)
	if err != nil {
		return err
	}
	collector := NewCollector(config.Allow)
	if program, err := os.Executable(); err == nil {
		collector.updater = &Updater{client: client, configPath: path, program: program}
	}
	log.Printf("homelabui-agent %s reporting to %s every %ds; allowed: %v", version, config.Server, config.Interval, config.Allow.Granted())

	fatal := make(chan error, 3)
	go func() { fatal <- reportLoop(ctx, client, collector, config.Interval) }()
	go func() { fatal <- commandLoop(ctx, client, collector) }()
	go func() { fatal <- inventoryLoop(ctx, client) }()
	select {
	case <-ctx.Done():
		return nil
	case err := <-fatal:
		return err
	}
}

func reportLoop(ctx context.Context, client *Client, collector *Collector, interval int) error {
	failures := 0
	for {
		report := collector.Collect(ctx)
		answer, err := client.Report(ctx, report)
		wait := time.Duration(interval) * time.Second
		switch {
		case errors.Is(err, errUnauthorized):
			return err
		case err != nil:
			failures++
			if failures == 1 || failures%20 == 0 {
				log.Printf("report failed (%d in a row): %v", failures, err)
			}
		default:
			if failures > 0 {
				log.Printf("reporting again after %d failures", failures)
			}
			failures = 0
			if answer.Interval >= 10 {
				wait = time.Duration(answer.Interval) * time.Second
			}
		}
		select {
		case <-ctx.Done():
			return nil
		case <-time.After(wait):
		}
	}
}

// inventoryLoop reads the inventory every hour and sends it when it changed, and at least once a day.
func inventoryLoop(ctx context.Context, client *Client) error {
	virt := virtualization(ctx)
	sent, sentAt := "", time.Time{}
	for {
		inventory := collectInventory(ctx, virt)
		if fingerprint := inventory.fingerprint(); fingerprint != sent || time.Since(sentAt) > 24*time.Hour {
			err := client.Inventory(ctx, inventory)
			switch {
			case errors.Is(err, errUnauthorized):
				return err
			case err != nil:
				log.Printf("sending the inventory failed: %v", err)
			default:
				sent, sentAt = fingerprint, time.Now()
			}
		}
		// After a failure, try again in five minutes rather than an hour.
		wait := time.Hour
		if sentAt.IsZero() || time.Since(sentAt) > time.Hour {
			wait = 5 * time.Minute
		}
		select {
		case <-ctx.Done():
			return nil
		case <-time.After(wait):
		}
	}
}

func commandLoop(ctx context.Context, client *Client, collector *Collector) error {
	backoff := 5 * time.Second
	for {
		commands, err := client.Commands(ctx)
		if errors.Is(err, errUnauthorized) {
			return err
		}
		if err != nil {
			if ctx.Err() != nil {
				return nil
			}
			select {
			case <-ctx.Done():
				return nil
			case <-time.After(backoff):
			}
			backoff = min(backoff*2, time.Minute)
			continue
		}
		backoff = 5 * time.Second
		for _, command := range commands {
			result := collector.Execute(ctx, command)
			log.Printf("command %s %s %s: ok=%t", command.ID, command.Action, command.Target, result.OK)
			if err := client.Answer(ctx, command.ID, result); err != nil {
				log.Printf("answering command %s failed: %v", command.ID, err)
			}
			if result.restart {
				return &restartError{program: collector.updater.program}
			}
		}
	}
}
