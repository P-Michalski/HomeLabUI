package com.example.backend.application.service.integrations.dockge;

import com.example.backend.application.dto.integrations.dockge.DockgeDtos.Overview;
import com.example.backend.application.dto.integrations.dockge.DockgeDtos.Stack;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.integrations.core.Versions;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.util.*;
import java.util.function.Function;
import java.util.regex.Pattern;

import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Dockge, a web interface for Docker Compose stacks. It talks only Socket.IO, so each read opens a short WebSocket,
 * signs in with the admin's username and password, takes the version and stack list Dockge sends, and closes.
 * Administrators can start, stop and restart the stacks Dockge manages.
 */
@Service
@RequiredArgsConstructor
public class DockgeService {
    private static final Set<String> ACTIONS = Set.of("start", "stop", "restart");
    private static final Pattern STACK_NAME = Pattern.compile("[a-z0-9][a-z0-9_-]{0,62}");

    private final IntegrationHttpClientFactory httpClients;
    private final JsonMapper jsonMapper;

    /** ws:// or wss:// for the integration's http:// or https:// address. */
    static URI socketUri(String url) {
        URI parsed = URI.create(url.trim().replaceAll("/+$", ""));
        String scheme = "https".equalsIgnoreCase(parsed.getScheme()) ? "wss" : "ws";
        String path = parsed.getRawPath() == null ? "" : parsed.getRawPath();
        return URI.create(scheme + "://" + parsed.getRawAuthority() + path + "/socket.io/?EIO=4&transport=websocket");
    }

    private <T> T withConnection(Integration integration, Function<DockgeConnection, T> work) {
        DockgeConnection connection;
        try {
            connection = DockgeConnection.open(jsonMapper, httpClients.buildHttpClient(integration), socketUri(integration.getUrl()),
                    String.valueOf(httpClients.getCredential(integration, "username")),
                    String.valueOf(httpClients.getCredential(integration, "password")));
        } catch (SecurityException e) {
            throw new IntegrationCallException(e.getMessage(), IntegrationCallException.Reason.AUTH);
        } catch (IllegalStateException e) {
            throw new IntegrationCallException(e.getMessage(), IntegrationCallException.Reason.UNREACHABLE);
        }
        try (connection) {
            return work.apply(connection);
        }
    }

    public void testConnection(Integration integration) {
        withConnection(integration, DockgeConnection::stacks);
    }

    public Overview getOverview(Integration integration) {
        return withConnection(integration, connection -> toOverview(toStacks(connection.stacks()), connection.info()));
    }

    public List<Stack> getStacks(Integration integration) {
        return withConnection(integration, connection -> toStacks(connection.stacks()));
    }

    /** Starts, stops or restarts one stack Dockge manages. */
    public void control(Integration integration, String action, String name) {
        if (!ACTIONS.contains(action)) throw new IllegalStateException("Unsupported action: " + action);
        if (name == null || !STACK_NAME.matcher(name).matches()) throw new IllegalStateException("That is not a Dockge stack.");
        withConnection(integration, connection -> {
            Stack stack = toStacks(connection.stacks()).stream().filter(item -> item.name().equals(name)).findFirst()
                    .orElseThrow(() -> new IllegalStateException("Dockge has no such stack."));
            if (!stack.managed()) throw new IllegalStateException("Dockge does not manage this stack, so it cannot " + action + " it.");
            List<Object> answer = connection.call("agent", "", action + "Stack", name);
            if (!DockgeConnection.ok(answer)) {
                Object message = answer.isEmpty() || !(answer.get(0) instanceof Map<?, ?> map) ? null : map.get("msg");
                throw new IllegalStateException("Dockge could not " + action + " the stack" + (message == null ? "." : ": " + message));
            }
            return null;
        });
    }

    @SuppressWarnings("unchecked")
    static List<Stack> toStacks(Map<String, Object> stackList) {
        Map<String, Object> stacks = stackList.get("stackList") instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.of();
        return stacks.values().stream()
                .filter(Map.class::isInstance)
                .map(value -> (Map<String, Object>) value)
                .map(stack -> new Stack(text(stack, "name"), status(stack.get("status")), Boolean.TRUE.equals(stack.get("isManagedByDockge")),
                        stack.get("tags") instanceof List<?> tags ? tags.stream().map(String::valueOf).toList() : List.of()))
                // Stopped stacks first, then by name.
                .sorted(Comparator.comparing((Stack stack) -> !"STOPPED".equals(stack.status())).thenComparing(Stack::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    static Overview toOverview(List<Stack> stacks, Map<String, Object> info) {
        String version = text(info, "version");
        String latest = text(info, "latestVersion");
        return new Overview(stacks.size(), count(stacks, "RUNNING"), count(stacks, "STOPPED"),
                stacks.stream().filter(stack -> !stack.managed()).count(), version, latest, Versions.isNewer(latest, version));
    }

    /** Dockge's codes: 1 a compose file only, 2 created, 3 running, 4 exited. */
    static String status(Object code) {
        int value = code instanceof Number number ? number.intValue() : 0;
        return switch (value) {
            case 1, 2 -> "CREATED";
            case 3 -> "RUNNING";
            case 4 -> "STOPPED";
            default -> "UNKNOWN";
        };
    }

    private static long count(List<Stack> stacks, String status) {
        return stacks.stream().filter(stack -> status.equals(stack.status())).count();
    }
}
