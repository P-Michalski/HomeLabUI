package main

import (
	"context"
	"strconv"
	"strings"
	"time"
)

// Execute runs one command, after checking it against this host's own list of allowed actions.
func (c *Collector) Execute(ctx context.Context, command Command) Result {
	if err := c.allow.Permits(command.Action, command.Target); err != nil {
		return Result{OK: false, Output: err.Error()}
	}
	verb := command.Action[strings.Index(command.Action, ".")+1:]
	switch {
	case strings.HasPrefix(command.Action, "service."):
		out, err := run(ctx, 2*time.Minute, "systemctl", verb, "--", command.Target)
		return outcome(out, err, "Service "+command.Target+": "+verb+" done")
	case strings.HasPrefix(command.Action, "container."):
		err := c.docker.Control(ctx, verb, command.Target)
		return outcome("", err, "Container "+command.Target+": "+verb+" done")
	case command.Action == "reboot":
		// Answer first; the reboot starts a few seconds later.
		go func() {
			time.Sleep(3 * time.Second)
			_, _ = run(context.Background(), time.Minute, "systemctl", "reboot")
		}()
		return Result{OK: true, Output: "Rebooting in a few seconds"}
	case command.Action == "updates.refresh":
		out, err := run(ctx, 5*time.Minute, "apt-get", "update", "-qq")
		if err == nil {
			updates := c.packageUpdates(ctx, true)
			if updates != nil {
				return Result{OK: true, Output: "Package lists refreshed: " + strconv.Itoa(updates.Count) + " updates"}
			}
		}
		return outcome(out, err, "Package lists refreshed")
	case command.Action == "agent.update":
		if err := c.updater.Update(ctx, command.Target); err != nil {
			return Result{OK: false, Output: err.Error()}
		}
		return Result{OK: true, Output: "Updated to " + command.Target + "; restarting", restart: true}
	}
	return Result{OK: false, Output: "unknown action"}
}

func outcome(out string, err error, success string) Result {
	out = strings.TrimSpace(out)
	if len(out) > 4000 {
		out = out[len(out)-4000:]
	}
	if err != nil {
		if out == "" {
			out = err.Error()
		}
		return Result{OK: false, Output: out}
	}
	if out == "" {
		out = success
	}
	return Result{OK: true, Output: out}
}
