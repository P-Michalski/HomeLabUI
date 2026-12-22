package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/pem"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

// program is a stand-in for the agent: a script that answers "version" and "check".
func program(version string, checkExit string) string {
	return "#!/bin/sh\ncase \"$1\" in version) echo " + version + ";; check) echo checked; exit " + checkExit + ";; esac\n"
}

// updaterFor serves body as the agent program over HTTPS, with the given checksum ("" for the right one).
func updaterFor(t *testing.T, body, checksum string) *Updater {
	t.Helper()
	if runtime.GOOS == "windows" {
		t.Skip("needs a shell script as the program")
	}
	if checksum == "" {
		sum := sha256.Sum256([]byte(body))
		checksum = hex.EncodeToString(sum[:])
	}
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Agent-Token") != "" {
			t.Error("the token was sent with the download")
		}
		w.Header().Set("X-Agent-Sha256", checksum)
		_, _ = w.Write([]byte(body))
	}))
	t.Cleanup(server.Close)
	dir := t.TempDir()
	ca := filepath.Join(dir, "ca.crt")
	if err := os.WriteFile(ca, pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: server.Certificate().Raw}), 0o600); err != nil {
		t.Fatal(err)
	}
	client, err := NewClient(server.URL, "secret", ca)
	if err != nil {
		t.Fatal(err)
	}
	installed := filepath.Join(dir, "homelabui-agent")
	if err := os.WriteFile(installed, []byte("old"), 0o755); err != nil {
		t.Fatal(err)
	}
	return &Updater{client: client, configPath: filepath.Join(dir, "agent.json"), program: installed}
}

func installed(t *testing.T, u *Updater) string {
	t.Helper()
	data, err := os.ReadFile(u.program)
	if err != nil {
		t.Fatal(err)
	}
	left, _ := filepath.Glob(filepath.Join(filepath.Dir(u.program), ".homelabui-agent-*"))
	if len(left) != 0 {
		t.Errorf("temporary files left behind: %v", left)
	}
	return string(data)
}

func TestUpdateReplacesTheProgram(t *testing.T) {
	body := program("2.0.0", "0")
	u := updaterFor(t, body, "")
	if err := u.Update(context.Background(), "2.0.0"); err != nil {
		t.Fatal(err)
	}
	if installed(t, u) != body {
		t.Error("the program was not replaced")
	}
}

func TestUpdateKeepsTheOldProgramWhenTheNewOneIsWrong(t *testing.T) {
	cases := []struct{ name, body, checksum, wanted, message string }{
		{"checksum", program("2.0.0", "0"), strings.Repeat("0", 64), "2.0.0", "checksum"},
		{"other version", program("1.9.0", "0"), "", "2.0.0", "instead of"},
		{"does not run", "not a program", "", "2.0.0", "does not run"},
		{"cannot connect", program("2.0.0", "1"), "", "2.0.0", "failed its check"},
		{"odd version", program("2.0.0", "0"), "", "--help", "not a valid version"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			u := updaterFor(t, c.body, c.checksum)
			err := u.Update(context.Background(), c.wanted)
			if err == nil || !strings.Contains(err.Error(), c.message) {
				t.Errorf("got %v, want an error with %q", err, c.message)
			}
			if installed(t, u) != "old" {
				t.Error("the old program was replaced")
			}
		})
	}
}

func TestDownloadNeedsHTTPS(t *testing.T) {
	client, err := NewClient("http://homelab.lan", "secret", "")
	if err != nil {
		t.Fatal(err)
	}
	if err := client.download(context.Background(), "/api/agent/download/amd64", &bytes.Buffer{}); err == nil || !strings.Contains(err.Error(), "HTTPS") {
		t.Errorf("got %v", err)
	}
}

func TestUpdatingIsRefusedUnlessTheHostAllowsIt(t *testing.T) {
	all, _ := parseAllow("service:*,container:*,reboot,updates")
	if all.Permits("agent.update", "2.0.0") == nil {
		t.Error("updating the agent has to be allowed on its own")
	}
	some, err := parseAllow("agent-update")
	if err != nil {
		t.Fatal(err)
	}
	if err := some.Permits("agent.update", "2.0.0"); err != nil {
		t.Error(err)
	}
	if granted := all.merge(some).Granted(); strings.Join(granted, " ") != "service:* container:* reboot updates.refresh agent.update" {
		t.Errorf("merged into %v", granted)
	}
	if granted := all.merge(all).Granted(); len(granted) != 4 {
		t.Errorf("merging twice repeats permissions: %v", granted)
	}
}
