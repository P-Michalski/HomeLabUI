package com.example.backend.application.service.integrations.wgeasy;

import com.example.backend.application.dto.integrations.wgeasy.WgEasyDtos.Client;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** wg-easy 15.5 shapes from the test lab (/api/client), and wg-easy 14 shapes (/api/wireguard/client). */
class WgEasyServiceTest {
    private static final Instant NOW = Instant.parse("2026-11-15T14:30:00Z");

    private static Map<String, Object> v15(int id, String name, boolean enabled, String handshake, String expires) {
        Map<String, Object> client = new HashMap<>(Map.of("id", id, "name", name, "ipv4Address", "10.8.0." + (id + 1), "enabled", enabled,
                "transferRx", 92, "transferTx", 180, "publicKey", "PUBLIC-key", "privateKey", "PRIVATE-key", "preSharedKey", "PSK-key",
                "postUp", "iptables -A secret-hook"));
        client.put("latestHandshakeAt", handshake);
        client.put("expiresAt", expires);
        return client;
    }

    @Test
    void readsVersion15ClientsWithoutKeysOrHooks() {
        List<Client> clients = WgEasyService.toClients(List.of(
                v15(3, "guest-tablet", false, null, null),
                v15(4, "old-router", true, null, "2026-11-01T00:00:00.000Z"),
                v15(1, "alice-phone", true, "2026-11-15T14:29:10.000Z", null),
                v15(2, "bob-laptop", true, "2026-11-15T12:00:00.000Z", null)), NOW);

        assertThat(clients).extracting(Client::name).containsExactly("alice-phone", "bob-laptop", "old-router", "guest-tablet");
        assertThat(clients).extracting(Client::connected).containsExactly(true, false, false, false);
        assertThat(clients.toString()).doesNotContain("key").doesNotContain("secret-hook");
        assertThat(clients.get(0).id()).isEqualTo("1");
        assertThat(clients.get(0).address()).isEqualTo("10.8.0.2");
        assertThat(clients.get(2).expired()).isTrue();
        assertThat(clients.get(3).enabled()).isFalse();
    }

    @Test
    void readsVersion14Clients() {
        Map<String, Object> client = new HashMap<>(Map.of("id", "6c4a1f57-0d1d-4a43-9c1b-58fd2e7d0f11", "name", "phone", "enabled", true,
                "address", "10.8.0.2", "transferRx", 1024, "transferTx", 2048, "latestHandshakeAt", "2026-11-15T14:28:30.000Z"));

        Client read = WgEasyService.toClients(List.of(client), NOW).get(0);

        assertThat(read.address()).isEqualTo("10.8.0.2");
        assertThat(read.connected()).isTrue();
        assertThat(read.expires()).isNull();
        assertThat(read.sent()).isEqualTo(2048);
    }
}
