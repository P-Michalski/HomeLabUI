package main

import (
	"os"
	"path/filepath"
	"reflect"
	"testing"
)

func TestDpkgKeepsInstalledPackagesWithTheirSource(t *testing.T) {
	text := "adduser\t3.152\t\t\tii \nlibssl3t64\t3.5.4-1~deb13u1\topenssl\t3.5.4-1~deb13u1\tii \nold-kernel\t6.1\t\t\trc \nlibc6\t2.41-12+b1\tglibc\t2.41-12\tii \n"
	want := []Package{
		{Name: "adduser", Version: "3.152", Source: "adduser", SourceVersion: "3.152"},
		{Name: "libc6", Version: "2.41-12+b1", Source: "glibc", SourceVersion: "2.41-12"},
		{Name: "libssl3t64", Version: "3.5.4-1~deb13u1", Source: "openssl", SourceVersion: "3.5.4-1~deb13u1"},
	}
	if got := parseDpkg(text); !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v", got)
	}
}

func TestLsblkKeepsPhysicalDisks(t *testing.T) {
	text := `{"blockdevices": [
		{"name": "zd0", "size": 34359738368, "model": null, "serial": null, "rota": false, "tran": null, "type": "disk"},
		{"name": "nvme0n1", "size": 480103981056, "model": "CT480E100SSD8 ", "serial": "S1", "rota": false, "tran": "nvme", "type": "disk"},
		{"name": "sda", "size": 4000787030016, "model": "HDD 4TB", "serial": "S2", "rota": "1", "tran": "sata", "type": "disk"},
		{"name": "sr0", "size": 1073741312, "model": "DVD", "serial": "S3", "rota": true, "tran": "sata", "type": "rom"}]}`
	want := []BlockDevice{
		{Name: "nvme0n1", Size: 480103981056, Model: "CT480E100SSD8", Serial: "S1", Transport: "nvme"},
		{Name: "sda", Size: 4000787030016, Model: "HDD 4TB", Serial: "S2", Rotational: true, Transport: "sata"},
	}
	if got := parseLsblk(text); !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v", got)
	}
}

func TestPhysicalInterfacesNeedADevice(t *testing.T) {
	root := t.TempDir()
	for _, name := range []string{"nic0", "vmbr0"} {
		if err := os.MkdirAll(filepath.Join(root, name), 0o755); err != nil {
			t.Fatal(err)
		}
		os.WriteFile(filepath.Join(root, name, "address"), []byte("b0:4f:13:15:b0:0f\n"), 0o644)
	}
	os.MkdirAll(filepath.Join(root, "nic0", "device"), 0o755)
	os.WriteFile(filepath.Join(root, "nic0", "speed"), []byte("1000\n"), 0o644)

	want := []NIC{{Name: "nic0", MAC: "b0:4f:13:15:b0:0f", SpeedMbs: 1000}}
	if got := physicalInterfaces(root); !reflect.DeepEqual(got, want) {
		t.Errorf("got %+v", got)
	}
}

func TestOsReleaseAndFingerprint(t *testing.T) {
	release := osRelease("PRETTY_NAME=\"Debian GNU/Linux 13 (trixie)\"\nID=debian\nVERSION_ID=\"13\"\nVERSION_CODENAME=trixie\n")
	if release["ID"] != "debian" || release["VERSION_ID"] != "13" || release["VERSION_CODENAME"] != "trixie" {
		t.Errorf("got %v", release)
	}
	a := Inventory{Packages: []Package{{Name: "curl", Version: "1"}}}
	b := Inventory{Packages: []Package{{Name: "curl", Version: "2"}}}
	if a.fingerprint() == b.fingerprint() || a.fingerprint() != a.fingerprint() {
		t.Error("the fingerprint must change with the inventory and only then")
	}
}
