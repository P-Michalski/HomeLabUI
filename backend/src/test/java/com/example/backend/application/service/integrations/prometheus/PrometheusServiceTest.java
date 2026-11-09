package com.example.backend.application.service.integrations.prometheus;

import com.example.backend.application.dto.integrations.prometheus.PrometheusDtos.Alert;
import com.example.backend.application.dto.integrations.prometheus.PrometheusDtos.Overview;
import com.example.backend.application.dto.integrations.prometheus.PrometheusDtos.Rule;
import com.example.backend.application.dto.integrations.prometheus.PrometheusDtos.Target;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class PrometheusServiceTest {

    @Test
    void targetsThatAreDownComeFirstAndAnEmptyErrorIsNoError() {
        List<Target> targets = PrometheusService.toTargets(List.of(
                Map.of("labels", Map.of("job", "a", "instance", "x"), "health", "up", "lastError", ""),
                Map.of("labels", Map.of("job", "b", "instance", "y"), "health", "down", "lastError", "refused")));

        assertEquals("b", targets.get(0).job());
        assertEquals("refused", targets.get(0).lastError());
        assertNull(targets.get(1).lastError());
    }

    @Test
    void firingAlertsComeFirstAndFallBackToTheDescription() {
        List<Alert> alerts = PrometheusService.toAlerts(List.of(
                Map.of("labels", Map.of("alertname", "Waiting"), "state", "pending", "annotations", Map.of(), "activeAt", "2026-01-02T00:00:00Z"),
                Map.of("labels", Map.of("alertname", "Down"), "state", "firing", "annotations", Map.of("description", "gone"), "activeAt", "2026-01-01T00:00:00Z")));

        assertEquals("Down", alerts.get(0).name());
        assertEquals("gone", alerts.get(0).summary());
    }

    @Test
    void overviewCountsTargetsAndAlerts() {
        Overview overview = PrometheusService.toOverview(Map.of("version", "3.16"), Map.of("storageRetention", "15d", "reloadConfigSuccess", true),
                Map.of("headStats", Map.of("numSeries", 757)),
                List.of(new Target("a", "x", "up", null, 0, null), new Target("b", "y", "down", "e", 0, null)),
                List.of(new Alert("Down", "firing", null, null, null)));

        assertEquals(1, overview.targetsUp());
        assertEquals(2, overview.targetsTotal());
        assertEquals(1, overview.firingAlerts());
        assertEquals(757, overview.series());
    }

    @Test
    void failingRulesComeFirst() {
        List<Rule> rules = PrometheusService.toRules(List.of(Map.of("name", "g", "rules", List.of(
                Map.of("name", "a", "type", "alerting", "health", "ok"),
                Map.of("name", "b", "type", "recording", "health", "err", "lastError", "bad")))));

        assertEquals(List.of("b", "a"), rules.stream().map(Rule::name).toList());
    }
}
