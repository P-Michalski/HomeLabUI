package main

import (
	"context"
	"encoding/json"
	"os/exec"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"time"
)

// Pool is one ZFS pool: its size and health, the errors of its devices and the last scrub.
type Pool struct {
	Name           string `json:"name"`
	Size           uint64 `json:"size"`
	Allocated      uint64 `json:"allocated"`
	Free           uint64 `json:"free"`
	Fragmentation  int    `json:"fragmentation"`
	Capacity       int    `json:"capacity"`
	Health         string `json:"health"`
	ReadErrors     uint64 `json:"readErrors"`
	WriteErrors    uint64 `json:"writeErrors"`
	ChecksumErrors uint64 `json:"checksumErrors"`
	// What `zpool status` says under "errors:", such as "No known data errors".
	DataErrors string `json:"dataErrors"`
	// The device lines that are not ONLINE, such as "sda3 DEGRADED 42 59 0 too many errors".
	Problems []string `json:"problems"`
	// The last scan: "scrub", "resilver" or "" when none ran; its end, and whether one is running now.
	Scan        string `json:"scan"`
	ScanEnd     int64  `json:"scanEnd,omitempty"`
	ScanRunning bool   `json:"scanRunning"`
}

// SmartDisk is the SMART health of one physical disk, from `smartctl --json`.
type SmartDisk struct {
	Device   string `json:"device"`
	Model    string `json:"model"`
	Serial   string `json:"serial"`
	Protocol string `json:"protocol"`
	// The disk's overall self-assessment; null when the disk does not say.
	Passed       *bool  `json:"passed"`
	Temperature  *int   `json:"temperature"`
	PowerOnHours *int64 `json:"powerOnHours"`
	// ATA counters that mean a disk is wearing out: reallocated, pending and uncorrectable sectors.
	Reallocated   int64 `json:"reallocated"`
	Pending       int64 `json:"pending"`
	Uncorrectable int64 `json:"uncorrectable"`
	ErrorLog      int64 `json:"errorLog"`
	// NVMe: wear in percent of the rated life, spare blocks left, media errors and the critical warning bits.
	PercentUsed     *int   `json:"percentUsed"`
	AvailableSpare  *int   `json:"availableSpare"`
	MediaErrors     *int64 `json:"mediaErrors"`
	CriticalWarning int    `json:"criticalWarning"`
}

// Proxmox is the state of a Proxmox VE node: its version, its own services and the cluster it is in.
type Proxmox struct {
	Version  string          `json:"version"`
	Kernel   string          `json:"kernel"`
	Services []Service       `json:"services"`
	Cluster  *ProxmoxCluster `json:"cluster"`
}

type ProxmoxCluster struct {
	Name    string        `json:"name"`
	Quorate bool          `json:"quorate"`
	Nodes   []ClusterNode `json:"nodes"`
}

type ClusterNode struct {
	Name   string `json:"name"`
	Online bool   `json:"online"`
}

var proxmoxServices = []string{"pve-cluster", "pvedaemon", "pveproxy", "pvestatd", "pvescheduler", "pve-firewall", "corosync"}

// pools reads every ZFS pool; nil when the host has no ZFS.
func pools(ctx context.Context) []Pool {
	if _, err := exec.LookPath("zpool"); err != nil {
		return nil
	}
	list, err := run(ctx, 20*time.Second, "zpool", "list", "-H", "-p", "-o", "name,size,alloc,free,frag,cap,health")
	if err != nil {
		return nil
	}
	status, _ := run(ctx, 20*time.Second, "zpool", "status", "-p")
	return mergePoolStatus(parseZpoolList(list), parseZpoolStatus(status, time.Local))
}

func parseZpoolList(text string) []Pool {
	result := []Pool{}
	for _, line := range strings.Split(strings.TrimSpace(text), "\n") {
		fields := strings.Split(line, "\t")
		if len(fields) < 7 {
			continue
		}
		number := func(value string) uint64 { n, _ := strconv.ParseUint(strings.TrimSpace(value), 10, 64); return n }
		percent := func(value string) int { n, _ := strconv.Atoi(strings.Trim(strings.TrimSpace(value), "%")); return n }
		result = append(result, Pool{Name: fields[0], Size: number(fields[1]), Allocated: number(fields[2]), Free: number(fields[3]),
			Fragmentation: percent(fields[4]), Capacity: percent(fields[5]), Health: strings.TrimSpace(fields[6]), Problems: []string{}})
	}
	return result
}

var scanEnd = regexp.MustCompile(`^(scrub|resilver)(?:ed)? .* on (.+)$`)

// parseZpoolStatus reads the parts of `zpool status -p` that the list leaves out: device errors, data errors and
// the last scrub or resilver.
func parseZpoolStatus(text string, zone *time.Location) map[string]Pool {
	result := map[string]Pool{}
	var pool *Pool
	inConfig := false
	for _, raw := range strings.Split(text, "\n") {
		line := strings.TrimSpace(raw)
		switch {
		case strings.HasPrefix(line, "pool: "):
			if pool != nil {
				result[pool.Name] = *pool
			}
			pool = &Pool{Name: strings.TrimPrefix(line, "pool: "), Problems: []string{}}
			inConfig = false
		case pool == nil:
		case strings.HasPrefix(line, "scan: "):
			scan := strings.TrimPrefix(line, "scan: ")
			switch {
			case strings.Contains(scan, "in progress"):
				pool.ScanRunning = true
				pool.Scan = strings.Fields(scan)[0]
			case scanEnd.MatchString(scan):
				match := scanEnd.FindStringSubmatch(scan)
				pool.Scan = match[1]
				if end, err := time.ParseInLocation("Mon Jan _2 15:04:05 2006", strings.Join(strings.Fields(match[2]), " "), zone); err == nil {
					pool.ScanEnd = end.Unix()
				} else if end, err := time.ParseInLocation("Mon Jan 2 15:04:05 2006", strings.Join(strings.Fields(match[2]), " "), zone); err == nil {
					pool.ScanEnd = end.Unix()
				}
			}
		case strings.HasPrefix(line, "config:"):
			inConfig = true
		case strings.HasPrefix(line, "errors: "):
			pool.DataErrors = strings.TrimPrefix(line, "errors: ")
			inConfig = false
		case inConfig && line != "" && !strings.HasPrefix(line, "NAME "):
			fields := strings.Fields(line)
			if len(fields) < 5 {
				continue
			}
			read, errRead := strconv.ParseUint(fields[2], 10, 64)
			write, errWrite := strconv.ParseUint(fields[3], 10, 64)
			checksum, errChecksum := strconv.ParseUint(fields[4], 10, 64)
			if errRead != nil || errWrite != nil || errChecksum != nil {
				continue
			}
			// The pool's own line repeats the sum; the devices below it carry the errors.
			if fields[0] != pool.Name {
				pool.ReadErrors += read
				pool.WriteErrors += write
				pool.ChecksumErrors += checksum
			}
			if fields[1] != "ONLINE" || read+write+checksum > 0 {
				if fields[0] != pool.Name {
					pool.Problems = append(pool.Problems, strings.Join(fields, " "))
				}
			}
		}
	}
	if pool != nil {
		result[pool.Name] = *pool
	}
	return result
}

func mergePoolStatus(list []Pool, status map[string]Pool) []Pool {
	for i, pool := range list {
		if detail, ok := status[pool.Name]; ok {
			list[i].ReadErrors, list[i].WriteErrors, list[i].ChecksumErrors = detail.ReadErrors, detail.WriteErrors, detail.ChecksumErrors
			list[i].DataErrors, list[i].Problems = detail.DataErrors, detail.Problems
			list[i].Scan, list[i].ScanEnd, list[i].ScanRunning = detail.Scan, detail.ScanEnd, detail.ScanRunning
		}
	}
	sort.Slice(list, func(i, j int) bool { return list[i].Name < list[j].Name })
	return list
}

// smartDisks reads SMART of every physical disk; nil when smartctl is missing.
func smartDisks(ctx context.Context) []SmartDisk {
	if _, err := exec.LookPath("smartctl"); err != nil {
		return nil
	}
	out, err := run(ctx, 10*time.Second, "lsblk", "-dn", "-o", "NAME,TYPE")
	if err != nil {
		return nil
	}
	result := []SmartDisk{}
	for _, name := range physicalDisks(out) {
		// smartctl reports problems in its exit code bits, so its output is read even when it "fails".
		data, _ := exec.CommandContext(ctx, "smartctl", "--json", "-a", "/dev/"+name).Output()
		if disk, ok := parseSmart(data); ok {
			result = append(result, disk)
		}
	}
	return result
}

// physicalDisks picks disks from `lsblk -dn -o NAME,TYPE`, leaving out ZFS volumes, loop and network devices.
func physicalDisks(text string) []string {
	disks := []string{}
	for _, line := range strings.Split(text, "\n") {
		fields := strings.Fields(line)
		if len(fields) != 2 || fields[1] != "disk" {
			continue
		}
		name := fields[0]
		if strings.HasPrefix(name, "zd") || strings.HasPrefix(name, "rbd") || strings.HasPrefix(name, "nbd") || strings.HasPrefix(name, "loop") {
			continue
		}
		disks = append(disks, name)
	}
	return disks
}

type smartJSON struct {
	Device struct {
		Name     string `json:"name"`
		Protocol string `json:"protocol"`
	} `json:"device"`
	ModelName   string `json:"model_name"`
	Serial      string `json:"serial_number"`
	SmartStatus *struct {
		Passed bool `json:"passed"`
	} `json:"smart_status"`
	Temperature *struct {
		Current int `json:"current"`
	} `json:"temperature"`
	PowerOnTime *struct {
		Hours int64 `json:"hours"`
	} `json:"power_on_time"`
	Attributes struct {
		Table []struct {
			ID  int `json:"id"`
			Raw struct {
				Value int64 `json:"value"`
			} `json:"raw"`
		} `json:"table"`
	} `json:"ata_smart_attributes"`
	ErrorLog struct {
		Summary struct {
			Count int64 `json:"count"`
		} `json:"summary"`
	} `json:"ata_smart_error_log"`
	NVMe *struct {
		CriticalWarning int   `json:"critical_warning"`
		AvailableSpare  int   `json:"available_spare"`
		PercentageUsed  int   `json:"percentage_used"`
		MediaErrors     int64 `json:"media_errors"`
	} `json:"nvme_smart_health_information_log"`
}

func parseSmart(data []byte) (SmartDisk, bool) {
	var parsed smartJSON
	if json.Unmarshal(data, &parsed) != nil || parsed.Device.Name == "" {
		return SmartDisk{}, false
	}
	disk := SmartDisk{Device: parsed.Device.Name, Model: parsed.ModelName, Serial: parsed.Serial, Protocol: parsed.Device.Protocol,
		ErrorLog: parsed.ErrorLog.Summary.Count}
	if parsed.SmartStatus != nil {
		passed := parsed.SmartStatus.Passed
		disk.Passed = &passed
	}
	if parsed.Temperature != nil && parsed.Temperature.Current > 0 {
		temperature := parsed.Temperature.Current
		disk.Temperature = &temperature
	}
	if parsed.PowerOnTime != nil {
		hours := parsed.PowerOnTime.Hours
		disk.PowerOnHours = &hours
	}
	for _, attribute := range parsed.Attributes.Table {
		switch attribute.ID {
		case 5:
			disk.Reallocated = attribute.Raw.Value
		case 197:
			disk.Pending = attribute.Raw.Value
		case 187, 198:
			disk.Uncorrectable = max(disk.Uncorrectable, attribute.Raw.Value)
		}
	}
	if parsed.NVMe != nil {
		used, spare, errors := parsed.NVMe.PercentageUsed, parsed.NVMe.AvailableSpare, parsed.NVMe.MediaErrors
		disk.PercentUsed, disk.AvailableSpare, disk.MediaErrors = &used, &spare, &errors
		disk.CriticalWarning = parsed.NVMe.CriticalWarning
	}
	return disk, true
}

// proxmox reads the node's Proxmox VE state; nil on hosts that are not Proxmox nodes.
func proxmox(ctx context.Context) *Proxmox {
	if _, err := exec.LookPath("pveversion"); err != nil {
		return nil
	}
	out, _ := run(ctx, 10*time.Second, "pveversion")
	node := &Proxmox{Services: []Service{}}
	node.Version, node.Kernel = parsePveVersion(out)
	for _, name := range proxmoxServices {
		state, _ := run(ctx, 5*time.Second, "systemctl", "is-active", name)
		state = strings.TrimSpace(state)
		// corosync only runs in a cluster; a single node without it is fine.
		if name == "corosync" && state != "active" && readFile("/etc/pve/corosync.conf") == "" {
			continue
		}
		node.Services = append(node.Services, Service{Name: name, State: state})
	}
	node.Cluster = parseMembers(readFile("/etc/pve/.members"))
	return node
}

var pveVersion = regexp.MustCompile(`pve-manager/([^/\s]+)\S*(?: \(running kernel: ([^)]+)\))?`)

func parsePveVersion(text string) (string, string) {
	match := pveVersion.FindStringSubmatch(text)
	if match == nil {
		return "", ""
	}
	return match[1], match[2]
}

// parseMembers reads /etc/pve/.members, which Proxmox keeps current: the cluster, whether it has quorum, the nodes.
func parseMembers(text string) *ProxmoxCluster {
	var members struct {
		Cluster *struct {
			Name    string `json:"name"`
			Quorate int    `json:"quorate"`
		} `json:"cluster"`
		Nodes map[string]struct {
			Online int `json:"online"`
		} `json:"nodelist"`
	}
	if json.Unmarshal([]byte(text), &members) != nil || members.Cluster == nil {
		return nil
	}
	cluster := &ProxmoxCluster{Name: members.Cluster.Name, Quorate: members.Cluster.Quorate == 1, Nodes: []ClusterNode{}}
	for name, node := range members.Nodes {
		cluster.Nodes = append(cluster.Nodes, ClusterNode{Name: name, Online: node.Online == 1})
	}
	sort.Slice(cluster.Nodes, func(i, j int) bool { return cluster.Nodes[i].Name < cluster.Nodes[j].Name })
	return cluster
}
