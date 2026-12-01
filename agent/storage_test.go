package main

import (
	"reflect"
	"testing"
	"time"
)

// From a Proxmox node whose SSD logs I/O errors (device names shortened).
const zpoolStatusDegraded = `  pool: rpool
 state: DEGRADED
status: One or more devices has experienced an unrecoverable error.  An
	attempt was made to correct the error.  Applications are unaffected.
action: Determine if the device needs to be replaced, and clear the errors
	using 'zpool clear' or replace the device with 'zpool replace'.
   see: https://openzfs.github.io/openzfs-docs/msg/ZFS-8000-9P
  scan: scrub repaired 0B in 00:00:08 with 0 errors on Sun Nov  8 00:24:09 2026
config:

	NAME                    STATE     READ WRITE CKSUM
	rpool                   DEGRADED     0     0     0
	  ata-SSD_128GB-part3   DEGRADED    42    59     0  too many errors

errors: No known data errors

  pool: tank
 state: ONLINE
  scan: resilvered 10.2G in 00:04:39 with 0 errors on Mon Nov 23 18:02:47 2026
config:

	NAME        STATE     READ WRITE CKSUM
	tank        ONLINE       0     0     0
	  mirror-0  ONLINE       0     0     0
	    sda     ONLINE       0     0     3
	    sdb     ONLINE       0     0     0

errors: No known data errors
`

func TestZpoolStatusFindsDeviceErrorsAndTheLastScan(t *testing.T) {
	status := parseZpoolStatus(zpoolStatusDegraded, time.UTC)

	rpool := status["rpool"]
	if rpool.ReadErrors != 42 || rpool.WriteErrors != 59 || rpool.ChecksumErrors != 0 {
		t.Errorf("rpool errors %d/%d/%d", rpool.ReadErrors, rpool.WriteErrors, rpool.ChecksumErrors)
	}
	if !reflect.DeepEqual(rpool.Problems, []string{"ata-SSD_128GB-part3 DEGRADED 42 59 0 too many errors"}) {
		t.Errorf("rpool problems %q", rpool.Problems)
	}
	if rpool.Scan != "scrub" || rpool.ScanEnd != time.Date(2026, 11, 8, 0, 24, 9, 0, time.UTC).Unix() || rpool.DataErrors != "No known data errors" {
		t.Errorf("rpool scan %+v", rpool)
	}
	tank := status["tank"]
	if tank.ChecksumErrors != 3 || tank.Scan != "resilver" || len(tank.Problems) != 1 {
		t.Errorf("tank %+v", tank)
	}
}

func TestZpoolListAndStatusTogether(t *testing.T) {
	list := parseZpoolList("rpool\t125627793408\t12635389952\t112992403456\t37\t10\tDEGRADED\n")
	pools := mergePoolStatus(list, parseZpoolStatus(zpoolStatusDegraded, time.UTC))

	if len(pools) != 1 || pools[0].Size != 125627793408 || pools[0].Capacity != 10 || pools[0].Fragmentation != 37 ||
		pools[0].Health != "DEGRADED" || pools[0].WriteErrors != 59 {
		t.Errorf("got %+v", pools)
	}
}

func TestZpoolStatusWhileScrubbing(t *testing.T) {
	status := parseZpoolStatus("  pool: rpool\n state: ONLINE\n  scan: scrub in progress since Sun Nov 29 10:00:01 2026\n", time.UTC)
	if !status["rpool"].ScanRunning || status["rpool"].Scan != "scrub" {
		t.Errorf("got %+v", status["rpool"])
	}
}

func TestSmartOfAnAtaDisk(t *testing.T) {
	data := []byte(`{"device":{"name":"/dev/sda","protocol":"ATA"},"model_name":"SSD 128GB","serial_number":"X1",
		"smart_status":{"passed":true},"temperature":{"current":52},"power_on_time":{"hours":6851},
		"ata_smart_attributes":{"table":[{"id":5,"raw":{"value":8}},{"id":187,"raw":{"value":2}},{"id":197,"raw":{"value":1}},{"id":198,"raw":{"value":0}}]},
		"ata_smart_error_log":{"summary":{"count":3}}}`)
	disk, ok := parseSmart(data)
	if !ok || *disk.Passed != true || *disk.Temperature != 52 || *disk.PowerOnHours != 6851 || disk.Reallocated != 8 ||
		disk.Pending != 1 || disk.Uncorrectable != 2 || disk.ErrorLog != 3 || disk.PercentUsed != nil {
		t.Errorf("got %+v", disk)
	}
}

func TestSmartOfAnNvmeDisk(t *testing.T) {
	data := []byte(`{"device":{"name":"/dev/nvme0","protocol":"NVMe"},"model_name":"NVMe 1TB","smart_status":{"passed":false},
		"nvme_smart_health_information_log":{"critical_warning":4,"available_spare":100,"percentage_used":93,"media_errors":0}}`)
	disk, ok := parseSmart(data)
	if !ok || *disk.Passed != false || *disk.PercentUsed != 93 || *disk.AvailableSpare != 100 || disk.CriticalWarning != 4 || disk.Temperature != nil {
		t.Errorf("got %+v", disk)
	}
	if _, ok := parseSmart([]byte(`{"smartctl":{"exit_status":2}}`)); ok {
		t.Error("output without a device must be skipped")
	}
}

func TestPhysicalDisksLeaveOutVolumes(t *testing.T) {
	got := physicalDisks("sda  disk\nsr0  rom\nzd0  disk\nzd16 disk\nnvme0n1 disk\nloop0 loop\n")
	if !reflect.DeepEqual(got, []string{"sda", "nvme0n1"}) {
		t.Errorf("got %v", got)
	}
}

func TestProxmoxVersionAndCluster(t *testing.T) {
	version, kernel := parsePveVersion("pve-manager/9.2.21/4f6e0ac86f9e8c7f (running kernel: 7.0.14-25-pve)\n")
	if version != "9.2.21" || kernel != "7.0.14-25-pve" {
		t.Errorf("got %q %q", version, kernel)
	}
	cluster := parseMembers(`{"nodename": "olgierd", "version": 15,
		"cluster": { "name": "Test-Cluster", "version": 3, "nodes": 3, "quorate": 1 },
		"nodelist": { "eredin": { "id": 2, "online": 1, "ip": "192.168.1.199"}, "olgierd": { "id": 1, "online": 0, "ip": "192.168.1.197"} } }`)
	want := &ProxmoxCluster{Name: "Test-Cluster", Quorate: true, Nodes: []ClusterNode{{"eredin", true}, {"olgierd", false}}}
	if !reflect.DeepEqual(cluster, want) {
		t.Errorf("got %+v", cluster)
	}
	if parseMembers(`{"nodename": "pve", "version": 1}`) != nil {
		t.Error("a node without a cluster has no cluster")
	}
}
