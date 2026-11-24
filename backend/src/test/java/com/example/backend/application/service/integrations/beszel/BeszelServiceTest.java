package com.example.backend.application.service.integrations.beszel;

import com.example.backend.application.dto.integrations.beszel.BeszelDtos.Alert;
import com.example.backend.application.dto.integrations.beszel.BeszelDtos.Container;
import com.example.backend.application.dto.integrations.beszel.BeszelDtos.Overview;
import com.example.backend.application.dto.integrations.beszel.BeszelDtos.SystemInfo;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class BeszelServiceTest {
    private static final List<Map<String, Object>> SYSTEMS = List.of(
            Map.of("id", "a", "name", "hl-tools", "host", "192.168.1.143", "status", "up",
                    "info", Map.of("cpu", 6.8, "mp", 68.4, "dp", 15.2, "u", 3600, "v", "0.21.2", "la", List.of(0.2, 0.3, 0.5))),
            Map.of("id", "b", "name", "hl-ai-net", "host", "192.168.1.166", "status", "up",
                    "info", Map.of("cpu", 3.2, "mp", 70.9, "dp", 29.4, "v", "0.18.0")),
            Map.of("id", "c", "name", "backup-box", "host", "192.168.1.50", "status", "down", "info", Map.of()));

    @Test
    void listsMachinesDownFirstAndMarksAgentsOlderThanTheHub() {
        List<SystemInfo> systems = BeszelService.toSystems(SYSTEMS, "0.21.2");

        assertEquals(List.of("backup-box", "hl-ai-net", "hl-tools"), systems.stream().map(SystemInfo::name).toList());
        assertTrue(systems.get(1).outdatedAgent());
        assertFalse(systems.get(2).outdatedAgent());
        assertEquals(List.of(0.2, 0.3, 0.5), systems.get(2).load());
        assertEquals(3600L, systems.get(2).uptimeSeconds());
        assertNull(systems.get(0).cpu());
    }

    @Test
    void sumsUpTheMachinesThatAnswer() {
        Overview overview = BeszelService.toOverview(BeszelService.toSystems(SYSTEMS, "0.21.2"), 2, "0.21.2");

        assertEquals(3, overview.systems());
        assertEquals(2, overview.up());
        assertEquals(1, overview.down());
        assertEquals(5.0, overview.averageCpu());
        assertEquals("hl-ai-net", overview.highestMemorySystem());
        assertEquals(2, overview.alertsTriggered());
    }

    @Test
    void takesTheNewestContainerSampleOfEachMachineBusiestFirst() {
        List<Container> containers = BeszelService.toContainers(SYSTEMS, List.of(
                Map.of("system", "a", "stats", List.of(Map.of("n", "upsnap", "c", 0.1, "m", 40.0), Map.of("n", "scrutiny", "c", 1.5, "m", 120.0))),
                Map.of("system", "b", "stats", List.of(Map.of("n", "ollama", "c", 2.0, "m", 900.0))),
                // An older sample of hl-tools, which must not be counted again.
                Map.of("system", "a", "stats", List.of(Map.of("n", "upsnap", "c", 5.0, "m", 999.0)))));

        assertEquals(List.of("ollama", "scrutiny", "upsnap"), containers.stream().map(Container::name).toList());
        assertEquals("hl-tools", containers.get(1).system());
    }

    @Test
    void listsFiringAlertsFirstWithTheMachineName() {
        List<Alert> alerts = BeszelService.toAlerts(SYSTEMS, List.of(
                Map.of("system", "a", "name", "CPU", "value", 80, "min", 5, "triggered", false),
                Map.of("system", "b", "name", "Memory", "value", 60, "min", 1, "triggered", true)));

        assertEquals("hl-ai-net", alerts.get(0).system());
        assertTrue(alerts.get(0).triggered());
        assertEquals(5, alerts.get(1).minutes());
    }

    @Test
    void comparesVersionsPartByPart() {
        assertTrue(BeszelService.isOlder("0.9.1", "0.10.0"));
        assertFalse(BeszelService.isOlder("0.10.0", "0.9.1"));
        assertFalse(BeszelService.isOlder("0.21.2", "0.21.2"));
        assertTrue(BeszelService.isOlder("0.21", "0.21.1"));
        assertFalse(BeszelService.isOlder(null, "0.21.1"));
    }
}
