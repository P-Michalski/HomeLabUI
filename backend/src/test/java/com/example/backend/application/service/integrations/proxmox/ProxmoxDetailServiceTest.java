package com.example.backend.application.service.integrations.proxmox;

import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.BackupOverview;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.ConfigEntry;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.HistoryPoint;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.NodeService;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.Snapshot;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ProxmoxDetailServiceTest {

    @Test
    void configShowsAllowedFieldsAndHidesSecrets() {
        List<ConfigEntry> entries = ProxmoxDetailService.toConfigEntries(Map.of(
                "cores", 2,
                "scsi0", "local-zfs:vm-100-disk-0,size=32G",
                "net0", "virtio=AA:BB,bridge=vmbr0",
                "cipassword", "secret-value",
                "description", "notes",
                "hookscript", "local:snippets/hook.sh"
        ));

        List<String> keys = entries.stream().map(ConfigEntry::key).toList();
        assertEquals(List.of("cores", "net0", "scsi0"), keys);
        assertFalse(entries.stream().anyMatch(entry -> entry.value().contains("secret-value")));
    }

    @Test
    void enabledServicesThatStoppedComeFirst() {
        List<NodeService> services = ProxmoxDetailService.toServices(List.of(
                Map.of("name", "a-running", "state", "running", "unit-state", "enabled"),
                Map.of("name", "b-disabled", "state", "dead", "unit-state", "disabled"),
                Map.of("name", "c-failed", "state", "dead", "unit-state", "enabled")
        ));

        assertEquals(List.of("c-failed", "a-running", "b-disabled"), services.stream().map(NodeService::name).toList());
    }

    @Test
    void snapshotsLeaveOutTheCurrentState() {
        List<Snapshot> snapshots = ProxmoxDetailService.toSnapshots(List.of(
                Map.of("name", "current", "description", "You are here!"),
                Map.of("name", "older", "snaptime", 100),
                Map.of("name", "newer", "snaptime", 200)
        ));

        assertEquals(List.of("newer", "older"), snapshots.stream().map(Snapshot::name).toList());
    }

    @Test
    void historySkipsSamplesWithoutData() {
        List<HistoryPoint> history = ProxmoxDetailService.toHistory(List.of(
                Map.of("time", 1),
                Map.of("time", 2, "cpu", 0.5, "memused", 10, "memtotal", 20)
        ), "memused", "memtotal");

        assertEquals(1, history.size());
        assertEquals(10, history.get(0).memoryUsed());
    }

    @Test
    void backupJobsDescribeTheirTargets() {
        BackupOverview overview = ProxmoxDetailService.toBackupOverview(
                List.of(Map.of("id", "a", "enabled", 1, "all", 1), Map.of("id", "b", "enabled", 0, "vmid", "100,101")),
                List.of(Map.of("vmid", 102, "name", "docker", "type", "lxc"))
        );

        assertTrue(overview.jobs().get(0).enabled());
        assertEquals("All guests", overview.jobs().get(0).target());
        assertEquals("100,101", overview.jobs().get(1).target());
        assertEquals(102, overview.uncoveredGuests().get(0).vmid());
    }

    @Test
    void severalNodesCanBeChosen() {
        assertEquals(List.of("a", "b"), ProxmoxAdapter.nodeTargets(Map.of("targets", List.of("a", "b", "a"))));
    }

    @Test
    void widgetsSavedWithOneNodeKeepWorking() {
        assertEquals(List.of("a"), ProxmoxAdapter.nodeTargets(Map.of("target", "a")));
        assertEquals(List.of("a"), ProxmoxAdapter.nodeTargets(Map.of("target", "a", "targets", List.of())));
    }

    @Test
    void noChosenNodeIsReported() {
        assertThrows(IllegalStateException.class, () -> ProxmoxAdapter.nodeTargets(Map.of("targets", List.of())));
    }

    @Test
    void unknownHistoryPeriodFallsBackToHour() {
        assertEquals("hour", ProxmoxDetailService.safePeriod("forever"));
        assertEquals("week", ProxmoxDetailService.safePeriod("week"));
    }
}
