package com.example.backend.application.service.integrations.crowdsec;

import com.example.backend.application.dto.integrations.crowdsec.CrowdSecDtos.Alert;
import com.example.backend.application.dto.integrations.crowdsec.CrowdSecDtos.Decision;
import com.example.backend.application.dto.integrations.crowdsec.CrowdSecDtos.Overview;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class CrowdSecServiceTest {
    // As the Local API answers /v1/alerts: each alert with its source and the decisions it made.
    private static final List<Map<String, Object>> ALERTS = List.of(
            Map.of("id", 4, "scenario", "crowdsecurity/ssh-bf", "kind", "crowdsec", "events_count", 6, "created_at", "2026-11-23T18:14:07Z",
                    "source", Map.of("scope", "Ip", "value", "203.0.113.50", "cn", "NL", "as_name", "Example AS"),
                    "decisions", List.of(Map.of("id", 5, "value", "203.0.113.50", "scope", "Ip", "type", "ban", "origin", "crowdsec",
                            "scenario", "crowdsecurity/ssh-bf", "duration", "3h59m30.5s"))),
            Map.of("id", 5, "scenario", "crowdsecurity/ssh-slow-bf", "kind", "crowdsec", "events_count", 10, "created_at", "2026-11-23T18:14:07Z",
                    "source", Map.of("scope", "Ip", "value", "203.0.113.50"),
                    "decisions", List.of(Map.of("id", 5, "value", "203.0.113.50", "scope", "Ip", "type", "ban", "origin", "crowdsec",
                            "scenario", "crowdsecurity/ssh-bf", "duration", "3h59m30.5s"))),
            Map.of("id", 3, "scenario", "bad range (test)", "kind", "cscli", "events_count", 1, "created_at", "2026-11-22T18:13:10Z",
                    "source", Map.of("scope", "Range", "value", "198.51.100.0/24"),
                    "decisions", List.of(Map.of("id", 3, "value", "198.51.100.0/24", "scope", "Range", "type", "ban", "origin", "cscli",
                            "scenario", "bad range (test)", "duration", "167h59m59s"))),
            Map.of("id", 1, "scenario", "old", "kind", "cscli", "events_count", 1, "created_at", "2026-11-01T10:00:00Z",
                    "source", Map.of("scope", "Ip", "value", "203.0.113.9"),
                    "decisions", List.of(Map.of("id", 1, "value", "203.0.113.9", "scope", "Ip", "type", "ban", "origin", "cscli",
                            "duration", "-2h3m"))));

    @Test
    void listsEachActiveDecisionOnceLongestFirstAndDropsExpiredOnes() {
        List<Decision> decisions = CrowdSecService.toDecisions(ALERTS);

        assertEquals(List.of(3L, 5L), decisions.stream().map(Decision::id).toList());
        assertEquals(604799L, decisions.get(0).expiresIn());
        assertEquals(14370L, decisions.get(1).expiresIn());
        assertEquals("crowdsecurity/ssh-bf", decisions.get(1).reason());
    }

    @Test
    void listsAlertsNewestFirstWithTheirSource() {
        List<Alert> alerts = CrowdSecService.toAlerts(ALERTS);

        assertEquals(1, alerts.get(alerts.size() - 1).id());
        Alert ssh = alerts.stream().filter(alert -> alert.id() == 4).findFirst().orElseThrow();
        assertEquals("203.0.113.50", ssh.source());
        assertEquals("NL", ssh.country());
        assertEquals("Example AS", ssh.network());
        assertEquals(6, ssh.events());
    }

    @Test
    void sumsUpTheLastDay() {
        List<Alert> alerts = CrowdSecService.toAlerts(ALERTS);
        long now = java.time.Instant.parse("2026-11-23T19:00:00Z").getEpochSecond();
        Overview overview = CrowdSecService.toOverview(alerts, CrowdSecService.toDecisions(ALERTS), now);

        assertEquals(2, overview.activeDecisions());
        assertEquals(2, overview.blockedAddresses());
        // The range was added 24 h 47 min before "now", so it is not in the last day.
        assertEquals(2, overview.alerts24h());
        // Alerts added by hand do not count as what was detected most.
        assertTrue(overview.topScenario().startsWith("crowdsecurity/ssh"));
    }

    @Test
    void readsGoDurations() {
        assertEquals(14370L, CrowdSecService.seconds("3h59m30.5s"));
        assertEquals(-7380L, CrowdSecService.seconds("-2h3m"));
        assertEquals(0L, CrowdSecService.seconds("250ms"));
        assertNull(CrowdSecService.seconds("soon"));
    }
}
