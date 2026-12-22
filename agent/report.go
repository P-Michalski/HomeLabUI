package main

// Report is what the agent sends every interval. Fields it cannot read on this host are left out (null).
type Report struct {
	Version        string        `json:"version"`
	Hostname       string        `json:"hostname"`
	OS             string        `json:"os"`
	Kernel         string        `json:"kernel"`
	Arch           string        `json:"arch"`
	Virtualization string        `json:"virtualization,omitempty"`
	UptimeSeconds  int64         `json:"uptimeSeconds"`
	CPU            CPU           `json:"cpu"`
	Memory         Memory        `json:"memory"`
	Disks          []Disk        `json:"disks"`
	Network        []Interface   `json:"network"`
	Temperatures   []Temperature `json:"temperatures"`
	FailedServices []string      `json:"failedServices"`
	Services       []Service     `json:"services"`
	Containers     []Container   `json:"containers"`
	Updates        *Updates      `json:"updates"`
	Pools          []Pool        `json:"pools"`
	Smart          []SmartDisk   `json:"smart"`
	Proxmox        *Proxmox      `json:"proxmox"`
	RebootRequired bool          `json:"rebootRequired"`
	Allowed        []string      `json:"allowed"`
}

type CPU struct {
	Model string `json:"model"`
	Cores int    `json:"cores"`
	// Percent of all cores in use since the previous report; null in the first one.
	UsagePercent *float64  `json:"usagePercent"`
	Load         []float64 `json:"load"`
}

type Memory struct {
	Total     uint64 `json:"total"`
	Used      uint64 `json:"used"`
	SwapTotal uint64 `json:"swapTotal"`
	SwapUsed  uint64 `json:"swapUsed"`
}

type Disk struct {
	Mount  string `json:"mount"`
	Device string `json:"device"`
	FS     string `json:"fs"`
	Total  uint64 `json:"total"`
	Used   uint64 `json:"used"`
}

type Interface struct {
	Name      string   `json:"name"`
	Addresses []string `json:"addresses"`
	RxBytes   uint64   `json:"rxBytes"`
	TxBytes   uint64   `json:"txBytes"`
	// Bytes per second since the previous report; null in the first one.
	RxRate *float64 `json:"rxRate"`
	TxRate *float64 `json:"txRate"`
}

// Service is the state of a unit the host allows controlling, so its widget can show it.
type Service struct {
	Name  string `json:"name"`
	State string `json:"state"`
}

type Temperature struct {
	Name    string  `json:"name"`
	Celsius float64 `json:"celsius"`
}

type Container struct {
	ID     string `json:"id"`
	Name   string `json:"name"`
	Image  string `json:"image"`
	State  string `json:"state"`
	Status string `json:"status"`
	// "healthy", "unhealthy", "starting", or empty without a health check.
	Health string `json:"health,omitempty"`
}

type Updates struct {
	Count     int      `json:"count"`
	Security  int      `json:"security"`
	CheckedAt int64    `json:"checkedAt"`
	Packages  []string `json:"packages"`
}

// Command is an action HomeLabUI asks the agent to run.
type Command struct {
	ID     string `json:"id"`
	Action string `json:"action"`
	Target string `json:"target"`
}

// Result is what the agent answers after a command.
type Result struct {
	OK     bool   `json:"ok"`
	Output string `json:"output"`
	// The program was replaced: start again once the answer is sent.
	restart bool
}
