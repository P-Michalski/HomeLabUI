package main

import (
	"bufio"
	"context"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
)

// Collector reads the host. It keeps the previous CPU and network counters, so it can report rates.
type Collector struct {
	allow       Allow
	prevCPU     cpuTimes
	prevNet     map[string][2]uint64
	prevAt      time.Time
	updatesMu   sync.Mutex // the report loop and an updates.refresh command both read the package lists
	updates     *Updates
	docker      *Docker
	updatesTick time.Duration
	smart       []SmartDisk
	smartAt     time.Time
	updater     *Updater
}

// Containers see the host's disks but cannot read them, and are no Proxmox node.
var containerVirtualization = map[string]bool{"lxc": true, "lxc-libvirt": true, "docker": true, "podman": true, "openvz": true,
	"systemd-nspawn": true, "rkt": true, "wsl": true, "proot": true, "pouch": true, "container-other": true}

func NewCollector(allow Allow) *Collector {
	return &Collector{allow: allow, docker: NewDocker("/var/run/docker.sock"), updatesTick: time.Hour}
}

func (c *Collector) Collect(ctx context.Context) Report {
	now := time.Now()
	report := Report{
		Version:        version,
		Hostname:       hostname(),
		OS:             osName(),
		Kernel:         strings.TrimSpace(readFile("/proc/sys/kernel/osrelease")),
		Arch:           runtime.GOARCH,
		Virtualization: virtualization(ctx),
		UptimeSeconds:  uptime(),
		Allowed:        c.allow.Granted(),
	}

	report.CPU = CPU{Model: cpuModel(readFile("/proc/cpuinfo")), Cores: runtime.NumCPU(), Load: loadAverage(readFile("/proc/loadavg"))}
	times := parseCPUTimes(readFile("/proc/stat"))
	if c.prevCPU.total > 0 {
		report.CPU.UsagePercent = cpuUsage(c.prevCPU, times)
	}
	c.prevCPU = times

	report.Memory = parseMeminfo(readFile("/proc/meminfo"))
	report.Disks = disks(readFile("/proc/self/mounts"))

	counters := parseNetDev(readFile("/proc/net/dev"))
	report.Network = c.network(counters, now)
	c.prevNet, c.prevAt = counters, now

	report.Temperatures = temperatures()
	report.FailedServices = failedServices(ctx)
	report.Services = allowedServices(ctx, c.allow.Services)
	report.Containers = c.docker.Containers(ctx)
	report.Updates = c.packageUpdates(ctx, false)
	report.Pools = pools(ctx)
	if !containerVirtualization[report.Virtualization] {
		// Reading SMART can wake sleeping disks, so it is read every half hour, not with every report.
		if c.smartAt.IsZero() || time.Since(c.smartAt) > 30*time.Minute {
			c.smart, c.smartAt = smartDisks(ctx), time.Now()
		}
		report.Smart = c.smart
		report.Proxmox = proxmox(ctx)
	}
	_, err := os.Stat("/var/run/reboot-required")
	report.RebootRequired = err == nil
	return report
}

func readFile(path string) string {
	data, err := os.ReadFile(path)
	if err != nil {
		return ""
	}
	return string(data)
}

func hostname() string {
	name, _ := os.Hostname()
	return name
}

func osName() string {
	for _, line := range strings.Split(readFile("/etc/os-release"), "\n") {
		if value, ok := strings.CutPrefix(line, "PRETTY_NAME="); ok {
			return strings.Trim(value, `"`)
		}
	}
	return runtime.GOOS
}

func virtualization(ctx context.Context) string {
	out, err := run(ctx, 5*time.Second, "systemd-detect-virt")
	value := strings.TrimSpace(out)
	if value == "" && err != nil {
		return ""
	}
	return value
}

func uptime() int64 {
	fields := strings.Fields(readFile("/proc/uptime"))
	if len(fields) == 0 {
		return 0
	}
	seconds, _ := strconv.ParseFloat(fields[0], 64)
	return int64(seconds)
}

func cpuModel(cpuinfo string) string {
	for _, key := range []string{"model name", "Model", "Hardware"} {
		for _, line := range strings.Split(cpuinfo, "\n") {
			name, value, ok := strings.Cut(line, ":")
			if ok && strings.TrimSpace(name) == key {
				return strings.TrimSpace(value)
			}
		}
	}
	return ""
}

func loadAverage(loadavg string) []float64 {
	fields := strings.Fields(loadavg)
	load := []float64{}
	for i := 0; i < 3 && i < len(fields); i++ {
		value, _ := strconv.ParseFloat(fields[i], 64)
		load = append(load, value)
	}
	return load
}

type cpuTimes struct{ idle, total uint64 }

// parseCPUTimes reads the "cpu" line of /proc/stat: idle time (with I/O wait) and the total.
func parseCPUTimes(stat string) cpuTimes {
	for _, line := range strings.Split(stat, "\n") {
		fields := strings.Fields(line)
		if len(fields) < 5 || fields[0] != "cpu" {
			continue
		}
		var times cpuTimes
		for i, field := range fields[1:] {
			value, _ := strconv.ParseUint(field, 10, 64)
			// guest and guest_nice are already part of user and nice.
			if i >= 8 {
				break
			}
			times.total += value
			if i == 3 || i == 4 {
				times.idle += value
			}
		}
		return times
	}
	return cpuTimes{}
}

func cpuUsage(prev, now cpuTimes) *float64 {
	if now.total <= prev.total {
		return nil
	}
	busy := float64((now.total-prev.total)-(now.idle-prev.idle)) / float64(now.total-prev.total) * 100
	busy = float64(int(busy*10+0.5)) / 10
	return &busy
}

func parseMeminfo(meminfo string) Memory {
	values := map[string]uint64{}
	for _, line := range strings.Split(meminfo, "\n") {
		name, rest, ok := strings.Cut(line, ":")
		if !ok {
			continue
		}
		fields := strings.Fields(rest)
		if len(fields) == 0 {
			continue
		}
		value, _ := strconv.ParseUint(fields[0], 10, 64)
		values[name] = value * 1024
	}
	available, ok := values["MemAvailable"]
	if !ok {
		available = values["MemFree"] + values["Buffers"] + values["Cached"]
	}
	memory := Memory{Total: values["MemTotal"], SwapTotal: values["SwapTotal"]}
	if memory.Total > available {
		memory.Used = memory.Total - available
	}
	if memory.SwapTotal > values["SwapFree"] {
		memory.SwapUsed = memory.SwapTotal - values["SwapFree"]
	}
	return memory
}

var diskFileSystems = map[string]bool{"ext2": true, "ext3": true, "ext4": true, "xfs": true, "btrfs": true, "zfs": true,
	"vfat": true, "exfat": true, "f2fs": true, "ntfs": true, "ntfs3": true, "fuseblk": true, "nfs": true, "nfs4": true, "cifs": true}

// diskMounts picks the mounts worth showing from /proc/self/mounts: real file systems, each device once, and not the
// disks of virtual machines and containers on a Proxmox host, which would show up as hundreds of datasets.
func diskMounts(mounts string) [][3]string {
	seen := map[string]bool{}
	picked := [][3]string{}
	for _, line := range strings.Split(mounts, "\n") {
		fields := strings.Fields(line)
		if len(fields) < 3 || !diskFileSystems[fields[2]] {
			continue
		}
		device, mount := fields[0], strings.ReplaceAll(fields[1], `\040`, " ")
		// On a Proxmox host the guests' datasets are mounted under the pool (/rpool/data/subvol-101-disk-0); inside
		// a container the same dataset is its root, "/", and is kept.
		guestDisk := strings.Contains(mount, "/subvol-") || strings.Contains(mount, "/basevol-")
		if seen[device] || guestDisk || strings.HasPrefix(mount, "/var/lib/docker/") || strings.HasPrefix(mount, "/snap/") {
			continue
		}
		seen[device] = true
		picked = append(picked, [3]string{mount, device, fields[2]})
	}
	return picked
}

func disks(mounts string) []Disk {
	result := []Disk{}
	for _, mount := range diskMounts(mounts) {
		// Containers get single files mounted (/etc/hostname); only directories are file systems worth showing.
		if info, err := os.Stat(mount[0]); err != nil || !info.IsDir() {
			continue
		}
		var stat syscall.Statfs_t
		if syscall.Statfs(mount[0], &stat) != nil || stat.Blocks == 0 {
			continue
		}
		size := uint64(stat.Bsize)
		total := stat.Blocks * size
		used := total - stat.Bfree*size
		// What users can still write, as df counts it: used plus available, without the blocks kept for root.
		result = append(result, Disk{Mount: mount[0], Device: mount[1], FS: mount[2], Total: used + stat.Bavail*size, Used: used})
	}
	return result
}

var skippedInterfaces = []string{"lo", "veth", "docker", "br-", "tap", "fwbr", "fwpr", "fwln", "virbr", "tailscale", "cni", "flannel"}

// parseNetDev reads /proc/net/dev: received and sent bytes of each interface that is not virtual plumbing.
func parseNetDev(text string) map[string][2]uint64 {
	counters := map[string][2]uint64{}
	for _, line := range strings.Split(text, "\n") {
		name, rest, ok := strings.Cut(line, ":")
		if !ok {
			continue
		}
		name = strings.TrimSpace(name)
		skip := false
		for _, prefix := range skippedInterfaces {
			if strings.HasPrefix(name, prefix) {
				skip = true
			}
		}
		fields := strings.Fields(rest)
		if skip || len(fields) < 9 {
			continue
		}
		rx, _ := strconv.ParseUint(fields[0], 10, 64)
		tx, _ := strconv.ParseUint(fields[8], 10, 64)
		counters[name] = [2]uint64{rx, tx}
	}
	return counters
}

func (c *Collector) network(counters map[string][2]uint64, now time.Time) []Interface {
	names := make([]string, 0, len(counters))
	for name := range counters {
		names = append(names, name)
	}
	sort.Strings(names)
	result := []Interface{}
	for _, name := range names {
		value := counters[name]
		item := Interface{Name: name, Addresses: addresses(name), RxBytes: value[0], TxBytes: value[1]}
		if prev, ok := c.prevNet[name]; ok && now.After(c.prevAt) && value[0] >= prev[0] && value[1] >= prev[1] {
			seconds := now.Sub(c.prevAt).Seconds()
			rx, tx := float64(value[0]-prev[0])/seconds, float64(value[1]-prev[1])/seconds
			item.RxRate, item.TxRate = &rx, &tx
		}
		result = append(result, item)
	}
	return result
}

func addresses(name string) []string {
	result := []string{}
	iface, err := net.InterfaceByName(name)
	if err != nil {
		return result
	}
	addrs, _ := iface.Addrs()
	for _, addr := range addrs {
		if ip, _, err := net.ParseCIDR(addr.String()); err == nil && !ip.IsLinkLocalUnicast() {
			result = append(result, addr.String())
		}
	}
	return result
}

// temperatures reads the hardware sensors (hwmon), or the thermal zones on boards without them. Containers usually
// see neither.
func temperatures() []Temperature {
	result := []Temperature{}
	inputs, _ := filepath.Glob("/sys/class/hwmon/hwmon*/temp*_input")
	for _, input := range inputs {
		dir := filepath.Dir(input)
		celsius, ok := milliCelsius(readFile(input))
		if !ok {
			continue
		}
		name := strings.TrimSpace(readFile(filepath.Join(dir, "name")))
		if label := strings.TrimSpace(readFile(strings.TrimSuffix(input, "_input") + "_label")); label != "" {
			name += " " + label
		}
		result = append(result, Temperature{Name: name, Celsius: celsius})
	}
	if len(result) > 0 {
		return result
	}
	zones, _ := filepath.Glob("/sys/class/thermal/thermal_zone*/temp")
	for _, zone := range zones {
		if celsius, ok := milliCelsius(readFile(zone)); ok {
			result = append(result, Temperature{Name: strings.TrimSpace(readFile(filepath.Join(filepath.Dir(zone), "type"))), Celsius: celsius})
		}
	}
	return result
}

// milliCelsius turns a sensor's text into degrees. Sockets with no sensor behind them report about 126 to 128 °C on
// Dell and other boards; processors switch off well before that, so such values are not temperatures.
func milliCelsius(text string) (float64, bool) {
	value, err := strconv.ParseFloat(strings.TrimSpace(text), 64)
	if err != nil || value <= 0 || value >= 125000 {
		return 0, false
	}
	return float64(int(value/100+0.5)) / 10, true
}

// failedServices lists the systemd units in the failed state; nil when the host has no systemd.
func failedServices(ctx context.Context) []string {
	out, err := run(ctx, 10*time.Second, "systemctl", "list-units", "--state=failed", "--plain", "--no-legend", "--no-pager")
	if err != nil {
		return nil
	}
	return parseFailedUnits(out)
}

// allowedServices reports whether each unit the host allows controlling is active; "*" names no unit, so it adds none.
func allowedServices(ctx context.Context, names []string) []Service {
	services := []Service{}
	for _, name := range names {
		if name == "*" || !safeName.MatchString(name) {
			continue
		}
		out, _ := run(ctx, 5*time.Second, "systemctl", "is-active", "--", name)
		state := strings.TrimSpace(out)
		if state == "" {
			state = "unknown"
		}
		services = append(services, Service{Name: name, State: state})
	}
	return services
}

func parseFailedUnits(text string) []string {
	units := []string{}
	for _, line := range strings.Split(text, "\n") {
		fields := strings.Fields(strings.TrimLeft(line, "● *"))
		if len(fields) > 0 {
			units = append(units, fields[0])
		}
	}
	return units
}

// packageUpdates counts upgradable packages from the apt cache, at most once an hour, as reading it takes a while.
func (c *Collector) packageUpdates(ctx context.Context, force bool) *Updates {
	c.updatesMu.Lock()
	defer c.updatesMu.Unlock()
	if !force && c.updates != nil && time.Since(time.Unix(c.updates.CheckedAt, 0)) < c.updatesTick {
		return c.updates
	}
	if _, err := exec.LookPath("apt"); err != nil {
		return nil
	}
	out, err := run(ctx, 60*time.Second, "apt", "list", "--upgradable")
	if err != nil && out == "" {
		return c.updates
	}
	updates := parseAptUpgradable(out)
	updates.CheckedAt = time.Now().Unix()
	c.updates = &updates
	return c.updates
}

func parseAptUpgradable(text string) Updates {
	updates := Updates{Packages: []string{}}
	scanner := bufio.NewScanner(strings.NewReader(text))
	for scanner.Scan() {
		line := scanner.Text()
		name, rest, ok := strings.Cut(line, "/")
		if !ok || !strings.Contains(line, "upgradable from") {
			continue
		}
		updates.Count++
		suites := strings.Fields(rest)
		if len(suites) > 0 && strings.Contains(suites[0], "security") {
			updates.Security++
		}
		if len(updates.Packages) < 50 {
			updates.Packages = append(updates.Packages, name)
		}
	}
	return updates
}

// run starts a program without a shell and returns its output.
func run(ctx context.Context, timeout time.Duration, name string, args ...string) (string, error) {
	ctx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()
	cmd := exec.CommandContext(ctx, name, args...)
	cmd.Env = append(os.Environ(), "LC_ALL=C", "DEBIAN_FRONTEND=noninteractive")
	out, err := cmd.CombinedOutput()
	return string(out), err
}
