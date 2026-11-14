package com.example.backend.application.service.integrations.authentik;

import com.example.backend.application.dto.integrations.authentik.AuthentikDtos.Application;
import com.example.backend.application.dto.integrations.authentik.AuthentikDtos.Outpost;
import com.example.backend.application.dto.integrations.authentik.AuthentikDtos.SignIn;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Answer shapes copied from authentik 2026.8.5 in the test lab. */
class AuthentikServiceTest {
    @Test
    void readsSignInsWithoutPassingOnTheEventContext() {
        List<SignIn> signIns = AuthentikService.toSignIns(List.of(
                Map.of("action", "login_failed", "user", Map.of("pk", 6, "username", "bob", "email", "bob@homelab.test"),
                        "client_ip", "::ffff:192.168.0.207", "created", "2026-11-14T23:43:14.123456Z",
                        "context", Map.of("stage", Map.of("name", "default-authentication-password"), "password", "should never show",
                                "geo", Map.of("city", "Kraków", "country", "PL"))),
                Map.of("action", "login", "user", Map.of(), "client_ip", "10.0.0.5", "created", "2026-11-14T23:43:10Z",
                        "context", Map.of("username", "alice"))));

        assertThat(signIns.get(0)).isEqualTo(new SignIn("bob", "login_failed", "192.168.0.207",
                Instant.parse("2026-11-14T23:43:14.123456Z").getEpochSecond(), "Kraków, PL"));
        assertThat(signIns.get(1).user()).isEqualTo("alice");
        assertThat(signIns.toString()).doesNotContain("should never show").doesNotContain("bob@homelab.test");
    }

    @Test
    void readsApplicationsWithTheirProvider() {
        Application app = AuthentikService.toApplications(List.of(Map.of("name", "Jellyfin", "slug", "jellyfin", "group", "",
                "meta_launch_url", "http://192.168.1.112:8096",
                "provider_obj", Map.of("name", "Jellyfin proxy", "verbose_name", "Proxy Provider")))).get(0);

        assertThat(app).isEqualTo(new Application("Jellyfin", "jellyfin", null, "Jellyfin proxy", "Proxy Provider", "http://192.168.1.112:8096"));
    }

    @Test
    void anOutpostThatHasNotCheckedInForTenMinutesIsNotConnected() {
        long now = Instant.parse("2026-11-15T00:00:00Z").getEpochSecond();
        Map<String, Object> outpost = Map.of("pk", "55918d8f", "name", "authentik Embedded Outpost", "type", "proxy", "providers", List.of(1, 2));

        Outpost fresh = AuthentikService.toOutpost(outpost, List.of(Map.of("last_seen", "2026-11-14T23:58:00Z", "version", "2026.8.5",
                "version_outdated", false)), now);
        Outpost silent = AuthentikService.toOutpost(outpost, List.of(Map.of("last_seen", "2026-11-14T23:40:00Z", "version", "2026.2.1",
                "version_outdated", true)), now);
        Outpost never = AuthentikService.toOutpost(outpost, List.of(), now);

        assertThat(fresh.connected()).isTrue();
        assertThat(fresh.providers()).isEqualTo(2);
        assertThat(silent.connected()).isFalse();
        assertThat(silent.outdated()).isTrue();
        assertThat(never.connected()).isFalse();
        assertThat(never.lastSeen()).isNull();
    }
}
