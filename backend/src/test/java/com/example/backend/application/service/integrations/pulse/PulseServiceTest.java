package com.example.backend.application.service.integrations.pulse;

import com.example.backend.application.dto.integrations.pulse.PulseDtos.Alert;
import com.example.backend.application.dto.integrations.pulse.PulseDtos.AttentionItem;
import com.example.backend.application.dto.integrations.pulse.PulseDtos.Overview;
import com.example.backend.application.dto.integrations.pulse.PulseDtos.Resource;
import com.example.backend.application.dto.integrations.pulse.PulseDtos.Storage;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class PulseServiceTest {

    @Test
    void overviewReadsVerdicts() {
        Overview overview = PulseService.toOverview(Map.of("version", "6.7.0"), Map.of(
                "activeAlerts", 2, "nodes", 3, "verdicts", Map.of("ok", 5, "attention", 1, "critical", 4, "stale", 6)));

        assertEquals(2, overview.activeAlerts());
        assertEquals(5, overview.healthy());
        assertEquals(4, overview.critical());
    }

    @Test
    void attentionShowsTheTopReason() {
        List<AttentionItem> items = PulseService.toAttention(Map.of("attention", List.of(
                Map.of("name", "web", "type", "vm", "verdict", "critical", "topReason", Map.of("code", "critical_alert", "detail", "host-offline")),
                Map.of("name", "db", "type", "vm", "verdict", "attention", "topReason", Map.of("code", "telemetry_stale")))));

        assertEquals("host-offline", items.get(0).reason());
        assertEquals("telemetry_stale", items.get(1).reason());
    }

    @Test
    void resourcesWithProblemsComeFirstAndMissingMetricsStayEmpty() {
        List<Resource> resources = PulseService.toResources(List.of(
                Map.of("name", "a-fine", "type", "agent", "status", "online", "health", Map.of("verdict", "ok"),
                        "metrics", Map.of("cpu", Map.of("percent", 12.5), "memory", Map.of("percent", 40)), "uptime", 90),
                Map.of("name", "z-broken", "type", "vm", "status", "offline", "health", Map.of("verdict", "critical"))
        ));

        assertEquals("z-broken", resources.get(0).name());
        assertNull(resources.get(0).cpuPercent());
        assertEquals(12.5, resources.get(1).cpuPercent());
        assertNull(resources.get(1).diskPercent());
        assertEquals(90, resources.get(1).uptimeSeconds());
    }

    @Test
    void newestAlertsComeFirst() {
        List<Alert> alerts = PulseService.toAlerts(List.of(
                Map.of("id", "old", "level", "warning", "startTime", "1970-01-01T00:01:00Z"),
                Map.of("id", "new", "level", "critical", "startTime", "1970-01-01T00:02:00.5Z")
        ));

        assertEquals(List.of("new", "old"), alerts.stream().map(Alert::id).toList());
    }

    @Test
    void fullestStorageComesFirst() {
        List<Storage> storage = PulseService.toStorage(List.of(
                Map.of("name", "unknown", "status", "online"),
                Map.of("name", "low", "status", "online", "metrics", Map.of("disk", Map.of("percent", 10, "used", 1, "total", 10))),
                Map.of("name", "high", "status", "online", "metrics", Map.of("disk", Map.of("percent", 90, "used", 9, "total", 10)))
        ));

        assertEquals(List.of("high", "low", "unknown"), storage.stream().map(Storage::name).toList());
        assertEquals(9, storage.get(0).used());
    }
}
