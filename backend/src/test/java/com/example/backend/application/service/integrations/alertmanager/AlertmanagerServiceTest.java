package com.example.backend.application.service.integrations.alertmanager;

import com.example.backend.application.dto.integrations.alertmanager.AlertmanagerDtos.Alert;
import com.example.backend.application.dto.integrations.alertmanager.AlertmanagerDtos.Overview;
import com.example.backend.application.dto.integrations.alertmanager.AlertmanagerDtos.Silence;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class AlertmanagerServiceTest {

    @Test
    void criticalAlertsComeFirstAndFallBackToTheDescription() {
        List<Alert> alerts = AlertmanagerService.toAlerts(List.of(
                Map.of("labels", Map.of("alertname", "Low", "severity", "warning"), "status", Map.of("state", "active"), "annotations", Map.of(), "startsAt", "2026-01-02T00:00:00Z"),
                Map.of("labels", Map.of("alertname", "High", "severity", "critical"), "status", Map.of("state", "active"), "annotations", Map.of("description", "gone"), "startsAt", "2026-01-01T00:00:00Z")));

        assertEquals("High", alerts.get(0).name());
        assertEquals("critical", alerts.get(0).labels().get("severity"));
        assertEquals("gone", alerts.get(0).summary());
    }

    @Test
    void expiredSilencesAreLeftOutAndMatchersAreReadable() {
        List<Silence> silences = AlertmanagerService.toSilences(List.of(
                Map.of("comment", "old", "status", Map.of("state", "expired")),
                Map.of("comment", "now", "status", Map.of("state", "active"), "matchers", List.of(
                        Map.of("name", "a", "value", "1", "isRegex", false, "isEqual", true),
                        Map.of("name", "b", "value", "x.*", "isRegex", true, "isEqual", false)))));

        assertEquals(1, silences.size());
        assertEquals("a=1, b!~x.*", silences.get(0).matchers());
    }

    @Test
    void overviewCountsStates() {
        Overview overview = AlertmanagerService.toOverview(Map.of("versionInfo", Map.of("version", "0.32"), "cluster", Map.of("status", "ready")),
                List.of(new Alert("a", null, "active", null, null, null, Map.of()), new Alert("b", null, "suppressed", null, null, null, Map.of())),
                List.of(new Silence("c", "me", "", "active", null, "1"), new Silence("d", "me", "", "pending", null, "2")), 3);

        assertEquals(1, overview.active());
        assertEquals(1, overview.suppressed());
        assertEquals(1, overview.silences());
        assertEquals(3, overview.receivers());
        assertEquals("0.32", overview.version());
    }
}
