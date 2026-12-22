package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"time"
)

// maxProgram is far above the size of the agent; a bigger download is refused.
const maxProgram = 64 << 20

// updateTimeout stays below the 45 seconds HomeLabUI waits for an answer.
const updateTimeout = 40 * time.Second

// Updater replaces the agent's own program with the one HomeLabUI hands out. This runs a program from the server as
// root, so the host has to allow it ("agentUpdate" in agent.json), and only over a verified HTTPS connection.
type Updater struct {
	client     *Client
	configPath string
	program    string
}

// Update downloads the program, checks it and puts it in place. The running agent goes on until it is restarted.
func (u *Updater) Update(ctx context.Context, wanted string) error {
	if u == nil {
		return errors.New("this agent cannot update itself")
	}
	if !safeName.MatchString(wanted) {
		return fmt.Errorf("%q is not a valid version", wanted)
	}
	ctx, cancel := context.WithTimeout(ctx, updateTimeout)
	defer cancel()

	// Next to the program, so that putting it in place is one atomic rename.
	file, err := os.CreateTemp(filepath.Dir(u.program), ".homelabui-agent-*")
	if err != nil {
		return err
	}
	next := file.Name()
	defer os.Remove(next)
	err = u.client.download(ctx, "/api/agent/download/"+runtime.GOARCH, file)
	if err == nil {
		err = file.Sync()
	}
	if closeErr := file.Close(); err == nil {
		err = closeErr
	}
	if err != nil {
		return fmt.Errorf("downloading the agent: %w", err)
	}
	if err := os.Chmod(next, 0o755); err != nil {
		return err
	}
	// The new program has to run here, be the promised version, and reach HomeLabUI with this host's settings.
	// Otherwise the old one stays, as a broken agent could not be repaired from HomeLabUI.
	out, err := exec.CommandContext(ctx, next, "version").Output()
	if err != nil {
		return fmt.Errorf("the new agent does not run here: %w", err)
	}
	if got := strings.TrimSpace(string(out)); got != wanted {
		return fmt.Errorf("HomeLabUI sent version %s instead of %s", got, wanted)
	}
	if out, err := exec.CommandContext(ctx, next, "check", "--config", u.configPath).CombinedOutput(); err != nil {
		return fmt.Errorf("the new agent failed its check: %s", strings.TrimSpace(string(out)))
	}
	return os.Rename(next, u.program)
}

// download saves a program from HomeLabUI and compares it with the checksum sent along.
func (c *Client) download(ctx context.Context, path string, to io.Writer) error {
	if !strings.HasPrefix(c.server, "https://") {
		return errors.New("HomeLabUI is not reached over HTTPS, so the program could be swapped on the way; update this host with the command from the Agents page")
	}
	request, err := http.NewRequestWithContext(ctx, http.MethodGet, c.server+path, nil)
	if err != nil {
		return err
	}
	// No redirects: the program comes from HomeLabUI itself or not at all. The token is not needed, so it is not sent.
	direct := *c.poll
	direct.CheckRedirect = func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }
	response, err := direct.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode != http.StatusOK {
		return fmt.Errorf("HomeLabUI answered %d", response.StatusCode)
	}
	want := response.Header.Get("X-Agent-Sha256")
	if want == "" {
		return errors.New("HomeLabUI sent no checksum")
	}
	sum := sha256.New()
	size, err := io.Copy(io.MultiWriter(to, sum), io.LimitReader(response.Body, maxProgram+1))
	if err != nil {
		return err
	}
	if size > maxProgram {
		return errors.New("the program is too big")
	}
	if hex.EncodeToString(sum.Sum(nil)) != strings.ToLower(want) {
		return errors.New("the program does not match its checksum")
	}
	return nil
}
