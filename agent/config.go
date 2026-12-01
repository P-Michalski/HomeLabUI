package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"
	"strings"
)

// DefaultConfigPath is where the installer writes the configuration.
const DefaultConfigPath = "/etc/homelabui-agent/agent.json"

// Allow lists what HomeLabUI may ask this host to do. Everything else is refused here, on the host, whatever the
// server asks: taking over the server must not mean taking over every machine with an agent.
type Allow struct {
	// Systemd units that may be started, stopped and restarted, such as "nginx"; "*" allows every unit.
	Services []string `json:"services"`
	// Docker containers (by name) that may be started, stopped and restarted; "*" allows every container.
	Containers []string `json:"containers"`
	// Whether the host may be rebooted.
	Reboot bool `json:"reboot"`
	// Whether the package lists may be refreshed (apt-get update), so the update count is current.
	RefreshUpdates bool `json:"refreshUpdates"`
}

// Config is the agent's settings file. It holds the agent's token, so the installer makes it readable by root only.
type Config struct {
	Server   string `json:"server"`
	Token    string `json:"token"`
	CAFile   string `json:"caFile,omitempty"`
	Interval int    `json:"interval,omitempty"`
	Allow    Allow  `json:"allow"`
}

func loadConfig(path string) (*Config, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, err
	}
	var config Config
	if err := json.Unmarshal(data, &config); err != nil {
		return nil, fmt.Errorf("%s: %w", path, err)
	}
	if config.Server == "" || config.Token == "" {
		return nil, errors.New(path + ": server and token are required; run the installer again")
	}
	config.Server = strings.TrimRight(config.Server, "/")
	if config.Interval < 10 {
		config.Interval = 30
	}
	return &config, nil
}

func saveConfig(path string, config *Config) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o700); err != nil {
		return err
	}
	data, err := json.MarshalIndent(config, "", "  ")
	if err != nil {
		return err
	}
	return os.WriteFile(path, append(data, '\n'), 0o600)
}

// Names of units and containers: no spaces, slashes or shell characters, so they cannot become options or paths.
var safeName = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9@._:+-]{0,199}$`)

// Granted lists the permissions in the form the server shows them, such as "service:nginx" or "reboot".
func (a Allow) Granted() []string {
	granted := []string{}
	for _, service := range a.Services {
		granted = append(granted, "service:"+service)
	}
	for _, container := range a.Containers {
		granted = append(granted, "container:"+container)
	}
	if a.Reboot {
		granted = append(granted, "reboot")
	}
	if a.RefreshUpdates {
		granted = append(granted, "updates.refresh")
	}
	return granted
}

// Permits says whether an action may run, and why not when it may not.
func (a Allow) Permits(action, target string) error {
	switch action {
	case "service.start", "service.stop", "service.restart":
		if !safeName.MatchString(target) {
			return fmt.Errorf("%q is not a valid unit name", target)
		}
		if !matches(a.Services, strings.TrimSuffix(target, ".service")) {
			return fmt.Errorf("this host does not allow controlling the service %s", target)
		}
	case "container.start", "container.stop", "container.restart":
		if !safeName.MatchString(target) {
			return fmt.Errorf("%q is not a valid container name", target)
		}
		if !matches(a.Containers, target) {
			return fmt.Errorf("this host does not allow controlling the container %s", target)
		}
	case "reboot":
		if !a.Reboot {
			return errors.New("this host does not allow rebooting it")
		}
	case "updates.refresh":
		if !a.RefreshUpdates {
			return errors.New("this host does not allow refreshing its package lists")
		}
	default:
		return fmt.Errorf("unknown action %q", action)
	}
	return nil
}

func matches(allowed []string, name string) bool {
	for _, entry := range allowed {
		entry = strings.TrimSuffix(strings.TrimSpace(entry), ".service")
		if entry == "*" || entry == name {
			return true
		}
	}
	return false
}

// parseAllow reads the installer's --allow option: a comma-separated list such as "service:nginx,container:*,reboot".
func parseAllow(text string) (Allow, error) {
	allow := Allow{Services: []string{}, Containers: []string{}}
	for _, part := range strings.Split(text, ",") {
		part = strings.TrimSpace(part)
		switch {
		case part == "":
		case part == "reboot":
			allow.Reboot = true
		case part == "updates", part == "updates.refresh":
			allow.RefreshUpdates = true
		case strings.HasPrefix(part, "service:"):
			name := strings.TrimPrefix(part, "service:")
			if name != "*" && !safeName.MatchString(name) {
				return allow, fmt.Errorf("%q is not a valid unit name", name)
			}
			allow.Services = append(allow.Services, name)
		case strings.HasPrefix(part, "container:"):
			name := strings.TrimPrefix(part, "container:")
			if name != "*" && !safeName.MatchString(name) {
				return allow, fmt.Errorf("%q is not a valid container name", name)
			}
			allow.Containers = append(allow.Containers, name)
		default:
			return allow, fmt.Errorf("unknown permission %q (use service:NAME, container:NAME, reboot or updates)", part)
		}
	}
	return allow, nil
}
