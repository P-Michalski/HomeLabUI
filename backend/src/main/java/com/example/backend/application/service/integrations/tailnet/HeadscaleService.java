package com.example.backend.application.service.integrations.tailnet;

import com.example.backend.application.dto.integrations.tailnet.TailnetDtos.Node;
import com.example.backend.application.dto.integrations.tailnet.TailnetDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Headscale, the self-hosted Tailscale control server: its nodes, their users, addresses, whether they are connected
 * and when their keys expire. Reads the REST API with an API key ({@code headscale apikeys create}). Machine, node and
 * disco keys in the answer are never read.
 */
@Service
@RequiredArgsConstructor
public class HeadscaleService {
    private static final String SERVICE_NAME = "Headscale";

    private final IntegrationHttpClientFactory httpClients;

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    public void testConnection(Integration integration) {
        ApiResponses.getObject(SERVICE_NAME, client(integration), "/api/v1/user");
    }

    public Overview getOverview(Integration integration) {
        RestClient client = client(integration);
        String version = null;
        try {
            // /version is there from 0.26; older servers just leave the version out.
            version = text(ApiResponses.getObjectUnguarded(client, "/version"), "version");
        } catch (RuntimeException e) {
            // Optional.
        }
        int users = children(ApiResponses.getObject(SERVICE_NAME, client, "/api/v1/user"), "users").size();
        return Tailnet.overview(version, getNodes(integration), users, Instant.now());
    }

    public List<Node> getNodes(Integration integration) {
        return toNodes(children(ApiResponses.getObject(SERVICE_NAME, client(integration), "/api/v1/node"), "nodes"));
    }

    static List<Node> toNodes(List<Map<String, Object>> nodes) {
        return Tailnet.sorted(nodes.stream().map(node -> new Node(
                text(node, "givenName") != null ? text(node, "givenName") : text(node, "name"), text(node, "name"),
                text(child(node, "user"), "name"),
                node.get("ipAddresses") instanceof List<?> addresses ? addresses.stream().map(String::valueOf).toList() : List.of(),
                Boolean.TRUE.equals(node.get("online")), ApiResponses.epochSeconds(Tailnet.realDate(text(node, "lastSeen"))),
                ApiResponses.epochSeconds(Tailnet.realDate(text(node, "expiry"))), null, null, null,
                tags(node), null)).toList());
    }

    /** Headscale 0.26+ has "tags"; older versions split them into forcedTags and validTags. */
    private static List<String> tags(Map<String, Object> node) {
        for (String key : List.of("tags", "forcedTags", "validTags")) {
            if (node.get(key) instanceof List<?> tags && !tags.isEmpty()) return tags.stream().map(String::valueOf).toList();
        }
        return List.of();
    }
}
