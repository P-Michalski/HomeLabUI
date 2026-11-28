package com.example.backend.application.dto.map;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The homelab map: one graph of everything the user's integrations see. Credentials are never part of it. */
public final class HomelabMapDtos {
    private HomelabMapDtos() {
    }

    public record MapGraph(Instant generatedAt, List<MapNode> nodes, List<MapLink> links, List<MapSource> sources) {
    }

    /**
     * One thing on the map.
     *
     * @param kind         CLUSTER, SERVER, VM, LXC, DOCKER_HOST, CONTAINER, NETWORK_DEVICE, DEVICE, HOST or SERVICE
     * @param status       OK, OFF (stopped on purpose), UNKNOWN, WARNING or ERROR, including the open problems
     * @param parent       the node it runs on, or null for the top of the map
     * @param integrations the integrations that see it; more than one when several describe the same machine
     * @param url          for services, the address of the service
     */
    public record MapNode(String id, String kind, String label, String status, String parent, List<MapIntegration> integrations,
                          List<String> ips, Map<String, Object> facts, List<MapProblem> problems, String url) {
    }

    public record MapIntegration(UUID id, String name, String type) {
    }

    /** A connection that is not "runs on", such as a machine plugged into a network switch. */
    public record MapLink(String from, String to, String kind) {
    }

    public record MapProblem(Long id, String severity, String title, String detail, boolean acknowledged) {
    }

    /**
     * How one integration contributed: MAPPED (machines and containers), SERVICE (only itself) or FAILED (it could not be
     * read, so only itself is shown; message says why).
     */
    public record MapSource(UUID integrationId, String name, String type, String state, String message) {
    }
}
