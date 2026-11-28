package com.example.backend.application.service.integrations.grafana;

import com.example.backend.application.dto.integrations.grafana.GrafanaDtos.AlertRule;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Answer shapes copied from Grafana 13 (/api/prometheus/grafana/api/v1/rules in the test lab). */
class GrafanaServiceTest {
    private static Map<String, Object> rule(String name, String state, String health, String activeAt, String severity) {
        Map<String, Object> rule = new HashMap<>(Map.of("name", name, "state", state, "health", health, "activeAt", activeAt,
                "annotations", Map.of("summary", name + " summary"), "type", "alerting", "isPaused", false));
        rule.put("labels", severity == null ? Map.of() : Map.of("severity", severity));
        return rule;
    }

    @Test
    void listsFiringAndBrokenRulesFirst() {
        List<AlertRule> rules = GrafanaService.toAlerts(List.of(
                Map.of("name", "lab", "file", "Lab", "rules", List.of(
                        rule("Disk almost full", "inactive", "ok", "0001-01-01T00:00:00Z", null),
                        rule("Lab test alert", "firing", "ok", "2026-11-15T13:33:20Z", "warning"))),
                Map.of("name", "power", "file", "Power", "rules", List.of(
                        rule("UPS on battery", "pending", "ok", "2026-11-15T13:36:00Z", "critical"),
                        rule("Broken query", "inactive", "error", "0001-01-01T00:00:00Z", null)))));

        assertThat(rules).extracting(AlertRule::name).containsExactly("Lab test alert", "Broken query", "UPS on battery", "Disk almost full");
        assertThat(rules).extracting(AlertRule::state).containsExactly("firing", "error", "pending", "inactive");

        AlertRule firing = rules.get(0);
        assertThat(firing.folder()).isEqualTo("Lab");
        assertThat(firing.severity()).isEqualTo("warning");
        assertThat(firing.summary()).isEqualTo("Lab test alert summary");
        assertThat(firing.activeSince()).isEqualTo(Instant.parse("2026-11-15T13:33:20Z").getEpochSecond());
        // Grafana's "never" date is not a date.
        assertThat(rules.get(3).activeSince()).isNull();
    }

    @Test
    void oldStateNamesMeanInactive() {
        List<AlertRule> rules = GrafanaService.toAlerts(List.of(Map.of("file", "Lab", "rules", List.of(
                rule("A", "Normal", "ok", "0001-01-01T00:00:00Z", null), rule("B", "ok", "nodata", "0001-01-01T00:00:00Z", null)))));

        assertThat(rules).extracting(AlertRule::state).containsOnly("inactive");
    }
}
