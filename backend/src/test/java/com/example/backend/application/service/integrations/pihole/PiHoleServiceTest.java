package com.example.backend.application.service.integrations.pihole;

import com.example.backend.application.dto.integrations.pihole.PiHoleDtos.Component;
import com.example.backend.application.dto.integrations.pihole.PiHoleDtos.Overview;
import com.example.backend.application.dto.integrations.pihole.PiHoleDtos.Upstream;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PiHoleServiceTest {

    @Test
    void overviewReadsCountsAndBlockingState() {
        Overview overview = PiHoleService.toOverview(Map.of(
                "queries", Map.of("total", 7, "blocked", 2, "percent_blocked", 28.5, "cached", 1),
                "clients", Map.of("active", 3),
                "gravity", Map.of("domains_being_blocked", 78216)), Map.of("blocking", "enabled"));

        assertEquals(7, overview.queries());
        assertEquals(78216, overview.blocklistDomains());
        assertEquals(3, overview.clients());
        assertEquals("enabled", overview.blocking());
    }

    @Test
    void blocklistAndCacheAreNotUpstreams() {
        List<Upstream> upstreams = PiHoleService.toUpstreams(List.of(
                Map.of("ip", "blocklist", "name", "blocklist", "count", 50),
                Map.of("ip", "cache", "name", "cache", "count", 40),
                Map.of("ip", "9.9.9.9", "name", "", "count", 1),
                Map.of("ip", "8.8.8.8", "name", "dns.google", "count", 4, "statistics", Map.of("response", 0.05))));

        assertEquals(List.of("dns.google", "9.9.9.9"), upstreams.stream().map(Upstream::name).toList());
    }

    @Test
    void updateIsOfferedOnlyWhenALaterVersionIsKnown() {
        List<Component> components = PiHoleService.toComponents(Map.of(
                "core", Map.of("local", Map.of("version", "v6.5"), "remote", Map.of("version", "v6.6")),
                "web", Map.of("local", Map.of("version", "v6.6"), "remote", Map.of("version", "v6.6")),
                "ftl", Map.of("local", Map.of("version", "v6.8"))));

        assertTrue(components.get(0).updateAvailable());
        assertFalse(components.get(1).updateAvailable());
        assertFalse(components.get(2).updateAvailable());
    }
}
