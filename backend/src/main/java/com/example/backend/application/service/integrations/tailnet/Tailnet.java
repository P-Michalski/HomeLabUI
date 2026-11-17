package com.example.backend.application.service.integrations.tailnet;

import com.example.backend.application.dto.integrations.tailnet.TailnetDtos.Node;
import com.example.backend.application.dto.integrations.tailnet.TailnetDtos.Overview;

import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;

/** What Headscale and Tailscale have in common once their answers are read into {@link Node}s. */
final class Tailnet {
    static final Duration EXPIRING_SOON = Duration.ofDays(7);

    private Tailnet() {
    }

    static Overview overview(String version, List<Node> nodes, int users, Instant now) {
        long soon = now.plus(EXPIRING_SOON).getEpochSecond();
        long current = now.getEpochSecond();
        boolean knowsUpdates = nodes.stream().anyMatch(node -> node.updateAvailable() != null);
        return new Overview(version, nodes.size(), (int) nodes.stream().filter(Node::online).count(), users,
                (int) nodes.stream().filter(node -> node.expires() != null && node.expires() > current && node.expires() <= soon).count(),
                (int) nodes.stream().filter(node -> node.expires() != null && node.expires() <= current).count(),
                knowsUpdates ? (int) nodes.stream().filter(node -> Boolean.TRUE.equals(node.updateAvailable())).count() : null);
    }

    /** Offline first, then by name. */
    static List<Node> sorted(List<Node> nodes) {
        return nodes.stream().sorted(Comparator.comparing(Node::online).thenComparing(node -> Objects.toString(node.name(), ""))).toList();
    }

    /** Both servers write "0001-01-01T00:00:00Z" for "never". */
    static String realDate(String value) {
        return value == null || value.isBlank() || value.startsWith("0001-") ? null : value;
    }
}
