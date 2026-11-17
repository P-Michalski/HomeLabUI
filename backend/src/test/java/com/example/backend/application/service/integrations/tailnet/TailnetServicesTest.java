package com.example.backend.application.service.integrations.tailnet;

import com.example.backend.application.dto.integrations.tailnet.TailnetDtos.Node;
import com.example.backend.application.dto.integrations.tailnet.TailnetDtos.Overview;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Headscale shapes copied from Headscale 0.29.7 in the test lab (/api/v1/node); Tailscale shapes from the published
 * v2 API documentation (/api/v2/tailnet/-/devices?fields=all).
 */
class TailnetServicesTest {
    private static final Instant NOW = Instant.parse("2026-11-15T14:30:00Z");

    private static Map<String, Object> headscaleNode(String name, String user, boolean online, String expiry, List<String> tags) {
        Map<String, Object> node = new HashMap<>(Map.of("id", "1", "name", name, "givenName", name, "online", online,
                "lastSeen", "2026-11-15T14:25:29.579085338Z", "ipAddresses", List.of("100.64.0.1", "fd7a:115c:a1e0::1"),
                "user", Map.of("id", "1", "name", user), "tags", tags));
        node.put("machineKey", "mkey:secret-machine");
        node.put("nodeKey", "nodekey:secret-node");
        node.put("discoKey", "discokey:secret-disco");
        node.put("expiry", expiry);
        return node;
    }

    @Test
    void readsHeadscaleNodesWithoutKeys() {
        List<Node> nodes = HeadscaleService.toNodes(List.of(
                headscaleNode("lab-nas", "lab", true, null, List.of("tag:server")),
                headscaleNode("family-phone", "family", false, "2026-11-20T10:00:00Z", List.of()),
                headscaleNode("lab-laptop", "lab", true, "0001-01-01T00:00:00Z", List.of())));

        assertThat(nodes).extracting(Node::name).containsExactly("family-phone", "lab-laptop", "lab-nas");
        assertThat(nodes.toString()).doesNotContain("secret");
        Node phone = nodes.get(0);
        assertThat(phone.user()).isEqualTo("family");
        assertThat(phone.addresses()).containsExactly("100.64.0.1", "fd7a:115c:a1e0::1");
        assertThat(phone.expires()).isEqualTo(Instant.parse("2026-11-20T10:00:00Z").getEpochSecond());
        assertThat(nodes.get(1).expires()).isNull();
        assertThat(nodes.get(2).tags()).containsExactly("tag:server");
        assertThat(phone.clientVersion()).isNull();
        assertThat(phone.updateAvailable()).isNull();

        Overview overview = Tailnet.overview("v0.29.7", nodes, 2, NOW);
        assertThat(overview).isEqualTo(new Overview("v0.29.7", 3, 2, 2, 1, 0, null));
    }

    @Test
    void readsTailscaleDevicesAndTheirUpdates() {
        Map<String, Object> nas = new HashMap<>(Map.of("name", "nas.tail1234.ts.net", "hostname", "nas", "user", "admin@example.com",
                "addresses", List.of("100.101.102.103"), "os", "linux", "clientVersion", "1.80.2-t1234", "updateAvailable", true,
                "connectedToControl", true, "keyExpiryDisabled", true, "authorized", true));
        nas.put("expires", "0001-01-01T00:00:00Z");
        nas.put("lastSeen", "2026-11-15T14:29:00Z");
        nas.put("tags", List.of("tag:server"));
        Map<String, Object> phone = new HashMap<>(Map.of("name", "pixel.tail1234.ts.net", "hostname", "pixel", "user", "kid@example.com",
                "addresses", List.of("100.64.1.2"), "os", "android", "clientVersion", "1.92.0", "updateAvailable", false,
                "keyExpiryDisabled", false, "expires", "2026-11-01T00:00:00Z", "authorized", false));
        // An older answer without connectedToControl: seen two minutes ago counts as online.
        phone.put("lastSeen", "2026-11-15T14:28:00Z");

        List<Node> nodes = TailscaleService.toNodes(List.of(nas, phone), NOW);

        assertThat(nodes).extracting(Node::name).containsExactly("nas", "pixel");
        assertThat(nodes).extracting(Node::online).containsExactly(true, true);
        assertThat(nodes.get(0).expires()).isNull();
        assertThat(nodes.get(0).updateAvailable()).isTrue();
        assertThat(nodes.get(1).authorized()).isFalse();

        Overview overview = Tailnet.overview(null, nodes, 2, NOW);
        assertThat(overview.expired()).isEqualTo(1);
        assertThat(overview.updatesAvailable()).isEqualTo(1);
    }
}
