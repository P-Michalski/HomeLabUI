package main

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"sort"
	"strconv"
	"strings"
	"time"
)

// Inventory is what a host is made of: hardware, disks, network cards, system and installed packages. It changes
// rarely, so it is sent apart from the reports: when it changed, and once a day.
type Inventory struct {
	Hardware   Hardware      `json:"hardware"`
	System     System        `json:"system"`
	Disks      []BlockDevice `json:"disks"`
	Interfaces []NIC         `json:"interfaces"`
	// Installed packages; Source and SourceVersion name the source package, which security advisories use.
	Packages []Package `json:"packages"`
	// "dpkg", or empty on hosts whose packages the agent cannot read.
	PackageManager string `json:"packageManager"`
}

type Hardware struct {
	Vendor      string `json:"vendor"`
	Product     string `json:"product"`
	Board       string `json:"board"`
	BIOS        string `json:"bios"`
	BIOSDate    string `json:"biosDate"`
	CPU         string `json:"cpu"`
	Cores       int    `json:"cores"`
	MemoryBytes uint64 `json:"memoryBytes"`
}

type System struct {
	Name           string `json:"name"`
	ID             string `json:"id"`
	VersionID      string `json:"versionId"`
	Codename       string `json:"codename"`
	Kernel         string `json:"kernel"`
	Arch           string `json:"arch"`
	Virtualization string `json:"virtualization"`
}

type BlockDevice struct {
	Name       string `json:"name"`
	Size       uint64 `json:"size"`
	Model      string `json:"model"`
	Serial     string `json:"serial"`
	Rotational bool   `json:"rotational"`
	Transport  string `json:"transport"`
}

type NIC struct {
	Name     string `json:"name"`
	MAC      string `json:"mac"`
	SpeedMbs int    `json:"speedMbs"`
}

type Package struct {
	Name          string `json:"name"`
	Version       string `json:"version"`
	Source        string `json:"source"`
	SourceVersion string `json:"sourceVersion"`
}

func collectInventory(ctx context.Context, virtualization string) Inventory {
	release := osRelease(readFile("/etc/os-release"))
	inventory := Inventory{
		Hardware: Hardware{
			Vendor:   dmi("sys_vendor"),
			Product:  firstNonEmpty(dmi("product_name"), strings.TrimRight(readFile("/proc/device-tree/model"), "\x00")),
			Board:    strings.TrimSpace(dmi("board_vendor") + " " + dmi("board_name")),
			BIOS:     strings.TrimSpace(dmi("bios_vendor") + " " + dmi("bios_version")),
			BIOSDate: dmi("bios_date"),
			CPU:      cpuModel(readFile("/proc/cpuinfo")),
			Cores:    runtime.NumCPU(),
		},
		System: System{Name: release["PRETTY_NAME"], ID: release["ID"], VersionID: release["VERSION_ID"], Codename: release["VERSION_CODENAME"],
			Kernel: strings.TrimSpace(readFile("/proc/sys/kernel/osrelease")), Arch: runtime.GOARCH, Virtualization: virtualization},
		Disks:      []BlockDevice{},
		Interfaces: physicalInterfaces("/sys/class/net"),
		Packages:   []Package{},
	}
	inventory.Hardware.MemoryBytes = parseMeminfo(readFile("/proc/meminfo")).Total
	// Containers see the host's disks; they are the host's inventory, not the container's.
	if !containerVirtualization[virtualization] {
		if out, err := run(ctx, 10*time.Second, "lsblk", "-J", "-b", "-d", "-o", "NAME,SIZE,MODEL,SERIAL,ROTA,TRAN,TYPE"); err == nil {
			inventory.Disks = parseLsblk(out)
		}
	}
	if _, err := exec.LookPath("dpkg-query"); err == nil {
		out, err := run(ctx, 60*time.Second, "dpkg-query", "-W", "-f=${Package}\t${Version}\t${source:Package}\t${source:Version}\t${db:Status-Abbrev}\n")
		if err == nil {
			inventory.PackageManager = "dpkg"
			inventory.Packages = parseDpkg(out)
		}
	}
	return inventory
}

func dmi(name string) string {
	value := strings.TrimSpace(readFile("/sys/class/dmi/id/" + name))
	// Placeholders boards ship with instead of a value.
	switch strings.ToLower(value) {
	case "to be filled by o.e.m.", "default string", "system product name", "not specified", "none":
		return ""
	}
	return value
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func osRelease(text string) map[string]string {
	values := map[string]string{}
	for _, line := range strings.Split(text, "\n") {
		if key, value, ok := strings.Cut(strings.TrimSpace(line), "="); ok {
			values[key] = strings.Trim(value, `"'`)
		}
	}
	return values
}

func parseLsblk(text string) []BlockDevice {
	var parsed struct {
		Devices []struct {
			Name   string  `json:"name"`
			Size   uint64  `json:"size"`
			Model  *string `json:"model"`
			Serial *string `json:"serial"`
			Rota   any     `json:"rota"`
			Tran   *string `json:"tran"`
			Type   string  `json:"type"`
		} `json:"blockdevices"`
	}
	result := []BlockDevice{}
	if json.Unmarshal([]byte(text), &parsed) != nil {
		return result
	}
	value := func(text *string) string {
		if text == nil {
			return ""
		}
		return strings.TrimSpace(*text)
	}
	for _, device := range parsed.Devices {
		if device.Type != "disk" || len(physicalDisks(device.Name+" disk")) == 0 {
			continue
		}
		// Older lsblk prints ROTA as "1"/"0", newer as true/false.
		rotational := device.Rota == true || device.Rota == "1"
		result = append(result, BlockDevice{Name: device.Name, Size: device.Size, Model: value(device.Model), Serial: value(device.Serial),
			Rotational: rotational, Transport: value(device.Tran)})
	}
	return result
}

// physicalInterfaces lists network cards backed by a device, leaving out bridges, bonds, tunnels and veths.
func physicalInterfaces(root string) []NIC {
	result := []NIC{}
	entries, _ := os.ReadDir(root)
	for _, entry := range entries {
		dir := filepath.Join(root, entry.Name())
		if _, err := os.Stat(filepath.Join(dir, "device")); err != nil {
			continue
		}
		speed, _ := strconv.Atoi(strings.TrimSpace(readFile(filepath.Join(dir, "speed"))))
		result = append(result, NIC{Name: entry.Name(), MAC: strings.TrimSpace(readFile(filepath.Join(dir, "address"))), SpeedMbs: max(speed, 0)})
	}
	return result
}

// parseDpkg reads installed packages ("ii") from dpkg-query; a package without its own source names itself.
func parseDpkg(text string) []Package {
	result := []Package{}
	for _, line := range strings.Split(text, "\n") {
		fields := strings.Split(line, "\t")
		if len(fields) < 5 || strings.TrimSpace(fields[4]) != "ii" {
			continue
		}
		pkg := Package{Name: fields[0], Version: fields[1], Source: fields[2], SourceVersion: fields[3]}
		if pkg.Source == "" {
			pkg.Source = pkg.Name
		}
		if pkg.SourceVersion == "" {
			pkg.SourceVersion = pkg.Version
		}
		result = append(result, pkg)
	}
	sort.Slice(result, func(i, j int) bool { return result[i].Name < result[j].Name })
	return result
}

// fingerprint tells inventories apart, so an unchanged one is not sent again.
func (inventory Inventory) fingerprint() string {
	data, _ := json.Marshal(inventory)
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}
