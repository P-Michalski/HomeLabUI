package com.example.backend.application.service.integrations.glances;

import com.example.backend.application.dto.integrations.glances.GlancesDtos.FileSystem;
import com.example.backend.application.dto.integrations.glances.GlancesDtos.Process;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class GlancesServiceTest {

    @Test
    void readsUptimeWithAndWithoutDays() {
        assertEquals(20_649, GlancesService.parseUptime("\"5:44:09\""));
        assertEquals(279_849, GlancesService.parseUptime("3 days, 5:44:09"));
        assertEquals(86_400, GlancesService.parseUptime("1 day, 0:00:00"));
        assertNull(GlancesService.parseUptime("unknown"));
    }

    @Test
    void deviceMountedTwiceIsListedOnceUnderItsShortestPath() {
        List<FileSystem> result = GlancesService.toFileSystems(List.of(
                Map.of("device_name", "/dev/sda", "mnt_point", "/etc/hostname", "percent", 10.0),
                Map.of("device_name", "/dev/sda", "mnt_point", "/", "percent", 10.0),
                Map.of("device_name", "/dev/sdb", "mnt_point", "/data", "percent", 90.0)));

        assertEquals(List.of("/data", "/"), result.stream().map(FileSystem::mount).toList());
    }

    @Test
    void networkSkipsLoopbackAndVirtualInterfaces() {
        assertEquals(List.of("eth0"), GlancesService.toNetwork(List.of(
                Map.of("interface_name", "lo"),
                Map.of("interface_name", "veth12ab"),
                Map.of("interface_name", "eth0"))).stream().map(network -> network.name()).toList());
    }

    @Test
    void busiestProcessesComeFirst() {
        List<Process> result = GlancesService.toProcesses(List.of(
                Map.of("name", "idle", "cpu_percent", 0.1),
                Map.of("name", "busy", "cpu_percent", 40.0)));

        assertEquals("busy", result.get(0).name());
    }

    @Test
    void containerWithoutReadingsKeepsThemEmpty() {
        assertNull(GlancesService.toContainers(List.of(Map.of("name", "stopped", "status", "exited"))).get(0).cpuPercent());
    }
}
