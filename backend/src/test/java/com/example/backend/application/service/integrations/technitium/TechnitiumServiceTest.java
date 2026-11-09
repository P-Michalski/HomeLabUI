package com.example.backend.application.service.integrations.technitium;

import com.example.backend.application.dto.integrations.technitium.TechnitiumDtos.Overview;
import com.example.backend.application.dto.integrations.technitium.TechnitiumDtos.Ranked;
import com.example.backend.application.dto.integrations.technitium.TechnitiumDtos.Zone;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class TechnitiumServiceTest {

    @Test
    void errorsInsideANormalResponseAreRaised() {
        assertEquals("Technitium DNS rejected the token.", assertThrows(IllegalStateException.class, () -> TechnitiumService.unwrap(Map.of("status", "invalid-token"))).getMessage());
        assertThrows(IllegalStateException.class, () -> TechnitiumService.unwrap(Map.of("status", "error")));
        assertEquals(Map.of("a", 1), TechnitiumService.unwrap(Map.of("status", "ok", "response", Map.of("a", 1))));
    }

    @Test
    void overviewReadsStatistics() {
        Overview overview = TechnitiumService.toOverview("15.6", Map.of("totalQueries", 30, "totalBlocked", 2, "totalCached", 16, "totalServerFailure", 24, "zones", 1));

        assertEquals(30, overview.queries());
        assertEquals(24, overview.failed());
        assertEquals(1, overview.zones());
    }

    @Test
    void hostNameIsPreferredOverAddress() {
        List<Ranked> ranked = TechnitiumService.toRanked(List.of(Map.of("name", "127.0.0.1", "domain", "localhost", "hits", 4), Map.of("name", "10.0.0.1", "hits", 2)));

        assertEquals(List.of("localhost", "10.0.0.1"), ranked.stream().map(Ranked::name).toList());
    }

    @Test
    void zonesAreSortedByName() {
        List<Zone> zones = TechnitiumService.toZones(List.of(Map.of("name", "b.test", "type", "Primary"), Map.of("name", "a.test", "type", "Forwarder", "disabled", true)));

        assertEquals("a.test", zones.get(0).name());
        assertEquals(true, zones.get(0).disabled());
    }
}
