package com.example.backend.application.service.integrations.proxmox;

import com.example.backend.application.dto.integrations.proxmox.ProxmoxClusterOverviewDto;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxGuestDto;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxStorageDto;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxTaskDto;
import com.example.backend.domain.integrations.integration.Integration;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ProxmoxServiceTest {

    @Test
    void listsSharedStorageOnceAndKeepsLocalStoragePerNode() {
        List<ProxmoxStorageDto> storage = ProxmoxService.toStorage(List.of(
                Map.of("type", "storage", "storage", "nfs", "node", "a", "shared", 1, "status", "available", "disk", 5, "maxdisk", 10),
                Map.of("type", "storage", "storage", "nfs", "node", "b", "shared", 1, "status", "available", "disk", 5, "maxdisk", 10),
                Map.of("type", "storage", "storage", "local", "node", "a", "shared", 0, "status", "available", "disk", 1, "maxdisk", 2),
                Map.of("type", "storage", "storage", "local", "node", "b", "shared", 0, "status", "available", "disk", 1, "maxdisk", 2)
        ));

        assertEquals(3, storage.size());
        assertEquals("a", storage.get(0).node());
        assertNull(storage.get(2).node());
    }

    @Test
    void hidesTemplatesAndListsRunningGuestsFirst() {
        List<ProxmoxGuestDto> guests = ProxmoxService.toGuests(List.of(
                Map.of("type", "qemu", "vmid", 100, "name", "stopped", "status", "stopped"),
                Map.of("type", "lxc", "vmid", 200, "name", "running", "status", "running"),
                Map.of("type", "qemu", "vmid", 900, "name", "template", "status", "stopped", "template", 1)
        ));

        assertEquals(List.of(200L, 100L), guests.stream().map(ProxmoxGuestDto::vmid).toList());
    }

    @Test
    void hidesRoutineTasksAndClassifiesResults() {
        List<ProxmoxTaskDto> tasks = ProxmoxService.toTasks(List.of(
                Map.of("type", "aptupdate", "starttime", 500, "endtime", 501, "status", "OK"),
                Map.of("type", "vzdump", "starttime", 400, "endtime", 401, "status", "OK"),
                Map.of("type", "qmstart", "starttime", 300, "endtime", 301, "status", "VM quit"),
                Map.of("type", "vzdump", "starttime", 200, "endtime", 201, "status", "WARNINGS: 1"),
                Map.of("type", "qmigrate", "starttime", 600)
        ));

        assertEquals(List.of("RUNNING", "OK", "FAILED", "WARNING"), tasks.stream().map(ProxmoxTaskDto::result).toList());
        assertNull(tasks.get(0).endTime());
    }

    @Test
    void ignoresOfflineNodesInClusterTotals() {
        ProxmoxClusterOverviewDto overview = ProxmoxService.toOverview(
                List.of(Map.of("type", "cluster", "name", "lab", "quorate", 1)),
                List.of(
                        Map.of("type", "node", "status", "online", "cpu", 0.5, "maxcpu", 4, "mem", 2, "maxmem", 8),
                        Map.of("type", "node", "status", "offline", "cpu", 0, "maxcpu", 16, "mem", 0, "maxmem", 32)
                )
        );

        assertTrue(overview.quorate());
        assertEquals(1, overview.nodesOnline());
        assertEquals(2, overview.nodesTotal());
        assertEquals(0.5, overview.cpuUsage());
        assertEquals(8, overview.memoryTotal());
    }

    @Test
    void listsConfiguredAddressesWithoutDuplicates() {
        Integration integration = Integration.builder()
                .url("https://a:8006")
                .settings(Map.of("additionalUrls", List.of("https://b:8006", "https://a:8006")))
                .build();

        assertEquals(List.of("https://a:8006", "https://b:8006"), ProxmoxService.configuredUrls(integration));
    }

    @Test
    void findsGuestsButNotTemplatesOrUnknownIds() {
        List<Map<String, Object>> resources = List.of(
                Map.of("type", "qemu", "vmid", 100, "node", "a"),
                Map.of("type", "qemu", "vmid", 900, "node", "a", "template", 1),
                Map.of("type", "node", "vmid", 300, "node", "a")
        );

        assertEquals("a", ProxmoxService.findGuest(resources, 100).get("node"));
        assertThrows(IllegalStateException.class, () -> ProxmoxService.findGuest(resources, 900));
        assertThrows(IllegalStateException.class, () -> ProxmoxService.findGuest(resources, 300));
    }

    @Test
    void reportsLostQuorum() {
        ProxmoxClusterOverviewDto overview = ProxmoxService.toOverview(
                List.of(Map.of("type", "cluster", "name", "lab", "quorate", 0)),
                List.of()
        );

        assertFalse(overview.quorate());
    }
}
