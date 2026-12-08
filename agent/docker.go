package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"os"
	"sort"
	"strings"
	"time"
)

// Docker talks to the local Docker engine over its socket, without the docker command.
type Docker struct {
	socket string
	client *http.Client
}

func NewDocker(socket string) *Docker {
	transport := &http.Transport{DialContext: func(ctx context.Context, _, _ string) (net.Conn, error) {
		var dialer net.Dialer
		return dialer.DialContext(ctx, "unix", socket)
	}}
	return &Docker{socket: socket, client: &http.Client{Transport: transport, Timeout: 30 * time.Second}}
}

type dockerContainer struct {
	ID     string   `json:"Id"`
	Names  []string `json:"Names"`
	Image  string   `json:"Image"`
	State  string   `json:"State"`
	Status string   `json:"Status"`
}

// Containers lists every container, running or not; nil when the host has no Docker.
func (d *Docker) Containers(ctx context.Context) []Container {
	if _, err := os.Stat(d.socket); err != nil {
		return nil
	}
	request, _ := http.NewRequestWithContext(ctx, http.MethodGet, "http://docker/containers/json?all=1", nil)
	response, err := d.client.Do(request)
	if err != nil {
		return nil
	}
	defer response.Body.Close()
	var listed []dockerContainer
	if response.StatusCode != http.StatusOK || json.NewDecoder(response.Body).Decode(&listed) != nil {
		return nil
	}
	return toContainers(listed)
}

func toContainers(listed []dockerContainer) []Container {
	result := make([]Container, 0, len(listed))
	for _, item := range listed {
		name := item.ID
		if len(item.Names) > 0 {
			name = strings.TrimPrefix(item.Names[0], "/")
		}
		health := ""
		switch {
		case strings.Contains(item.Status, "(unhealthy)"):
			health = "unhealthy"
		case strings.Contains(item.Status, "(healthy)"):
			health = "healthy"
		case strings.Contains(item.Status, "(health: starting)"):
			health = "starting"
		}
		id := item.ID
		if len(id) > 12 {
			id = id[:12]
		}
		result = append(result, Container{ID: id, Name: name, Image: item.Image, State: item.State, Status: item.Status, Health: health})
	}
	sort.Slice(result, func(i, j int) bool { return result[i].Name < result[j].Name })
	return result
}

// Control starts, stops or restarts a container by name.
func (d *Docker) Control(ctx context.Context, verb, name string) error {
	request, _ := http.NewRequestWithContext(ctx, http.MethodPost, "http://docker/containers/"+url.PathEscape(name)+"/"+verb, nil)
	response, err := d.client.Do(request)
	if err != nil {
		return fmt.Errorf("docker is not reachable: %w", err)
	}
	defer response.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(response.Body, 2000))
	switch response.StatusCode {
	case http.StatusNoContent, http.StatusNotModified:
		return nil
	case http.StatusNotFound:
		return fmt.Errorf("there is no container %s", name)
	default:
		return fmt.Errorf("docker answered %d: %s", response.StatusCode, strings.TrimSpace(string(body)))
	}
}
