package main

import (
	"bytes"
	"context"
	"crypto/tls"
	"crypto/x509"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

// Client is the agent's connection to HomeLabUI. The agent always connects out; nothing listens on the host.
type Client struct {
	server string
	token  string
	http   *http.Client
	// Long polls wait up to 25 seconds on the server, so this client allows longer.
	poll *http.Client
}

// errUnauthorized means the server no longer knows the token: the agent was removed in HomeLabUI.
var errUnauthorized = errors.New("HomeLabUI refused the agent's token; the agent was removed or reinstalled")

func NewClient(server, token, caFile string) (*Client, error) {
	tlsConfig := &tls.Config{MinVersion: tls.VersionTLS12}
	if caFile != "" {
		pem, err := os.ReadFile(caFile)
		if err != nil {
			return nil, fmt.Errorf("reading the certificate authority: %w", err)
		}
		pool, err := x509.SystemCertPool()
		if err != nil || pool == nil {
			pool = x509.NewCertPool()
		}
		if !pool.AppendCertsFromPEM(pem) {
			return nil, fmt.Errorf("%s holds no certificate", caFile)
		}
		tlsConfig.RootCAs = pool
	}
	transport := &http.Transport{TLSClientConfig: tlsConfig, Proxy: http.ProxyFromEnvironment, IdleConnTimeout: 90 * time.Second}
	return &Client{
		server: strings.TrimRight(server, "/"),
		token:  token,
		http:   &http.Client{Transport: transport, Timeout: 30 * time.Second},
		poll:   &http.Client{Transport: transport, Timeout: 45 * time.Second},
	}, nil
}

func (c *Client) call(ctx context.Context, client *http.Client, method, path string, body, answer any) error {
	var reader io.Reader
	if body != nil {
		data, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(data)
	}
	request, err := http.NewRequestWithContext(ctx, method, c.server+path, reader)
	if err != nil {
		return err
	}
	request.Header.Set("Content-Type", "application/json")
	request.Header.Set("User-Agent", "homelabui-agent/"+version)
	if c.token != "" {
		request.Header.Set("X-Agent-Token", c.token)
	}
	response, err := client.Do(request)
	if err != nil {
		return err
	}
	defer response.Body.Close()
	if response.StatusCode == http.StatusUnauthorized {
		return errUnauthorized
	}
	if response.StatusCode >= 300 {
		text, _ := io.ReadAll(io.LimitReader(response.Body, 500))
		return fmt.Errorf("%s %s: HomeLabUI answered %d %s", method, path, response.StatusCode, strings.TrimSpace(string(text)))
	}
	if answer == nil {
		return nil
	}
	return json.NewDecoder(response.Body).Decode(answer)
}

type enrollRequest struct {
	Code     string `json:"code"`
	Hostname string `json:"hostname"`
	OS       string `json:"os"`
	Arch     string `json:"arch"`
	Version  string `json:"version"`
}

type enrollAnswer struct {
	Token    string `json:"token"`
	Name     string `json:"name"`
	Interval int    `json:"interval"`
}

func (c *Client) Enroll(ctx context.Context, request enrollRequest) (enrollAnswer, error) {
	var answer enrollAnswer
	err := c.call(ctx, c.http, http.MethodPost, "/api/agent/enroll", request, &answer)
	return answer, err
}

type reportAnswer struct {
	Interval int `json:"interval"`
}

func (c *Client) Report(ctx context.Context, report Report) (reportAnswer, error) {
	var answer reportAnswer
	err := c.call(ctx, c.http, http.MethodPost, "/api/agent/report", report, &answer)
	return answer, err
}

// Inventory sends what the host is made of; the server answers 204.
func (c *Client) Inventory(ctx context.Context, inventory Inventory) error {
	return c.call(ctx, c.poll, http.MethodPost, "/api/agent/inventory", inventory, nil)
}

// Commands waits for the next commands; it returns an empty list when none came in about 25 seconds.
func (c *Client) Commands(ctx context.Context) ([]Command, error) {
	var commands []Command
	err := c.call(ctx, c.poll, http.MethodGet, "/api/agent/commands", nil, &commands)
	return commands, err
}

func (c *Client) Answer(ctx context.Context, id string, result Result) error {
	return c.call(ctx, c.http, http.MethodPost, "/api/agent/commands/"+id, result, nil)
}
