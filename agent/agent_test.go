package main

import (
	"reflect"
	"testing"
)

func TestAllowRefusesWhatTheHostDidNotGrant(t *testing.T) {
	allow, err := parseAllow("service:nginx, container:*, updates")
	if err != nil {
		t.Fatal(err)
	}
	cases := []struct {
		action, target string
		allowed        bool
	}{
		{"service.restart", "nginx", true},
		{"service.restart", "nginx.service", true},
		{"service.stop", "sshd", false},
		{"container.stop", "jellyfin", true},
		{"reboot", "", false},
		{"updates.refresh", "", true},
		{"service.restart", "--help", false},
		{"container.start", "../etc", false},
		{"shell", "rm -rf /", false},
	}
	for _, c := range cases {
		if got := allow.Permits(c.action, c.target) == nil; got != c.allowed {
			t.Errorf("%s %q: allowed=%t, want %t", c.action, c.target, got, c.allowed)
		}
	}
	if want := []string{"service:nginx", "container:*", "updates.refresh"}; !reflect.DeepEqual(allow.Granted(), want) {
		t.Errorf("granted %v, want %v", allow.Granted(), want)
	}
}

func TestParseAllowRejectsUnknownPermissions(t *testing.T) {
	for _, text := range []string{"shell", "service:a b", "container:x;y"} {
		if _, err := parseAllow(text); err == nil {
			t.Errorf("%q was accepted", text)
		}
	}
	if allow, err := parseAllow(""); err != nil || len(allow.Granted()) != 0 {
		t.Errorf("an empty list should grant nothing: %v %v", allow.Granted(), err)
	}
}

func TestCPUUsageFromTwoSamples(t *testing.T) {
	first := parseCPUTimes("cpu  100 0 100 700 100 0 0 0 0 0\ncpu0 1 2 3 4 5")
	second := parseCPUTimes("cpu  150 0 150 750 150 0 0 0 0 0\n")
	if first.total != 1000 || first.idle != 800 {
		t.Fatalf("first sample %+v", first)
	}
	usage := cpuUsage(first, second)
	if usage == nil || *usage != 50 {
		t.Fatalf("usage %v, want 50", usage)
	}
	if cpuUsage(second, first) != nil {
		t.Error("a counter going back must not give a number")
	}
}

func TestMemoryUsesAvailableMemory(t *testing.T) {
	memory := parseMeminfo("MemTotal:  4000 kB\nMemFree: 500 kB\nMemAvailable: 1000 kB\nSwapTotal: 2000 kB\nSwapFree: 1500 kB\n")
	want := Memory{Total: 4000 * 1024, Used: 3000 * 1024, SwapTotal: 2000 * 1024, SwapUsed: 500 * 1024}
	if memory != want {
		t.Errorf("got %+v, want %+v", memory, want)
	}
}

func TestDiskMountsSkipGuestDisksAndDuplicates(t *testing.T) {
	mounts := `rpool/ROOT/pve-1 / zfs rw 0 0
proc /proc proc rw 0 0
rpool/data/subvol-901-disk-0 /rpool/data/subvol-901-disk-0 zfs rw 0 0
/dev/sda1 /boot/efi vfat rw 0 0
/dev/sdb1 /mnt/media\040disk ext4 rw 0 0
/dev/sdb1 /srv/media ext4 rw 0 0
overlay /var/lib/docker/overlay2/x/merged overlay rw 0 0
/dev/sdc1 /var/lib/docker/volumes ext4 rw 0 0
`
	got := diskMounts(mounts)
	want := [][3]string{{"/", "rpool/ROOT/pve-1", "zfs"}, {"/boot/efi", "/dev/sda1", "vfat"}, {"/mnt/media disk", "/dev/sdb1", "ext4"}}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %v\nwant %v", got, want)
	}
}

func TestDiskMountsKeepTheRootOfAContainer(t *testing.T) {
	got := diskMounts("rpool/data/subvol-933-disk-0 / zfs rw,xattr,posixacl 0 0\nnone /dev tmpfs rw 0 0\n")
	want := [][3]string{{"/", "rpool/data/subvol-933-disk-0", "zfs"}}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

func TestNetDevSkipsVirtualInterfaces(t *testing.T) {
	text := `Inter-|   Receive                                                |  Transmit
 face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed
    lo: 100 1 0 0 0 0 0 0 100 1 0 0 0 0 0 0
  eth0: 2000 20 0 0 0 0 0 0 3000 30 0 0 0 0 0 0
vethab12: 5 1 0 0 0 0 0 0 5 1 0 0 0 0 0 0
 vmbr0: 7000 70 0 0 0 0 0 0 8000 80 0 0 0 0 0 0
`
	want := map[string][2]uint64{"eth0": {2000, 3000}, "vmbr0": {7000, 8000}}
	if got := parseNetDev(text); !reflect.DeepEqual(got, want) {
		t.Errorf("got %v, want %v", got, want)
	}
}

func TestAptUpgradableCountsSecurityUpdates(t *testing.T) {
	text := `WARNING: apt does not have a stable CLI interface. Use with caution in scripts.

Listing...
libssl3t64/stable-security 3.5.4-1~deb13u2 amd64 [upgradable from: 3.5.4-1~deb13u1]
curl/stable 8.14.1-2+deb13u3 amd64 [upgradable from: 8.14.1-2+deb13u2]
`
	updates := parseAptUpgradable(text)
	if updates.Count != 2 || updates.Security != 1 || !reflect.DeepEqual(updates.Packages, []string{"libssl3t64", "curl"}) {
		t.Errorf("got %+v", updates)
	}
}

func TestFailedUnits(t *testing.T) {
	text := "● nut-monitor.service loaded failed failed Network UPS Tools - power device monitor\nsmartd.service loaded failed failed Self Monitoring\n"
	if got := parseFailedUnits(text); !reflect.DeepEqual(got, []string{"nut-monitor.service", "smartd.service"}) {
		t.Errorf("got %v", got)
	}
	if got := parseFailedUnits(""); len(got) != 0 {
		t.Errorf("no failed units should give an empty list, got %v", got)
	}
}

func TestContainersReadHealthFromStatus(t *testing.T) {
	got := toContainers([]dockerContainer{
		{ID: "0123456789abcdef", Names: []string{"/web"}, Image: "nginx", State: "running", Status: "Up 2 hours (healthy)"},
		{ID: "fedcba9876543210", Names: []string{"/db"}, Image: "postgres", State: "exited", Status: "Exited (1) 3 minutes ago"},
	})
	want := []Container{
		{ID: "fedcba987654", Name: "db", Image: "postgres", State: "exited", Status: "Exited (1) 3 minutes ago"},
		{ID: "0123456789ab", Name: "web", Image: "nginx", State: "running", Status: "Up 2 hours (healthy)", Health: "healthy"},
	}
	if !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v", got)
	}
}

func TestCPUModelOnIntelAndArm(t *testing.T) {
	if got := cpuModel("processor\t: 0\nmodel name\t: Intel(R) Celeron(R) J4105 CPU @ 1.50GHz\n"); got != "Intel(R) Celeron(R) J4105 CPU @ 1.50GHz" {
		t.Errorf("intel: %q", got)
	}
	if got := cpuModel("processor\t: 0\nBogoMIPS\t: 108.00\nModel\t\t: Raspberry Pi 5 Model B Rev 1.0\n"); got != "Raspberry Pi 5 Model B Rev 1.0" {
		t.Errorf("arm: %q", got)
	}
}

func TestTemperaturesLeaveOutSocketsWithoutASensor(t *testing.T) {
	if got, ok := milliCelsius("46000\n"); !ok || got != 46 {
		t.Errorf("46 degrees: %v %v", got, ok)
	}
	for _, text := range []string{"126000", "127000", "0", "-128000", ""} {
		if got, ok := milliCelsius(text); ok {
			t.Errorf("%q is not a temperature, got %v", text, got)
		}
	}
}
