package com.example.backend.application.service.integrations.truenas;

import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Talks to the TrueNAS JSON-RPC API. Sessions are kept open because every login is written
 * to the TrueNAS audit log, and a dashboard refreshes many widgets every few seconds.
 */
@Component
@RequiredArgsConstructor
public class TrueNasClient {
    private static final Duration IDLE_LIMIT = Duration.ofMinutes(5);
    private static final String API_PATH = "/api/current";

    private final JsonMapper jsonMapper;
    private final IntegrationHttpClientFactory httpClients;
    private final Map<UUID, TrueNasConnection> connections = new ConcurrentHashMap<>();

    /**
     * TrueNAS revokes an API key that arrives over an unencrypted connection,
     * so anything other than TLS is refused before a connection is attempted.
     */
    static URI webSocketUri(String url) {
        URI parsed;
        try {
            parsed = URI.create(url.trim());
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("The TrueNAS address is not valid.");
        }

        boolean encrypted = "https".equalsIgnoreCase(parsed.getScheme()) || "wss".equalsIgnoreCase(parsed.getScheme());
        if (!encrypted || parsed.getRawAuthority() == null) {
            throw new IllegalStateException("TrueNAS must use an https:// address, because it revokes API keys sent without encryption.");
        }
        return URI.create("wss://" + parsed.getRawAuthority() + API_PATH);
    }

    public Object call(Integration integration, String method, Object... params) {
        return withConnection(integration, connection -> connection.call(method, Arrays.asList(params)));
    }

    @SuppressWarnings("unchecked")
    public List<Map<String, Object>> list(Integration integration, String method, Object... params) {
        return call(integration, method, params) instanceof List<?> items ? (List<Map<String, Object>>) items : List.of();
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> map(Integration integration, String method, Object... params) {
        return call(integration, method, params) instanceof Map<?, ?> value ? (Map<String, Object>) value : Map.of();
    }

    public Map<String, Object> latestRealtimeSample(Integration integration) {
        return withConnection(integration, TrueNasConnection::latestRealtimeSample);
    }

    private <T> T withConnection(Integration integration, java.util.function.Function<TrueNasConnection, T> action) {
        // Connection tests use details that have not been saved, so there is nothing to reuse.
        if (integration.getId() == null) {
            try (TrueNasConnection connection = open(integration)) {
                return action.apply(connection);
            }
        }

        try {
            return action.apply(sharedConnection(integration));
        } catch (TrueNasConnection.ConnectionLostException e) {
            connections.remove(integration.getId());
            try {
                return action.apply(sharedConnection(integration));
            } catch (TrueNasConnection.ConnectionLostException again) {
                throw new IllegalStateException("The connection to TrueNAS was lost.");
            }
        }
    }

    private TrueNasConnection sharedConnection(Integration integration) {
        closeIdleConnections();
        return connections.compute(integration.getId(), (id, existing) -> {
            if (existing != null && existing.isUsable(configurationOf(integration))) {
                return existing;
            }
            if (existing != null) {
                existing.close();
            }
            return open(integration);
        });
    }

    private void closeIdleConnections() {
        connections.entrySet().removeIf(entry -> {
            boolean idle = entry.getValue().isIdleLongerThan(IDLE_LIMIT);
            if (idle) {
                entry.getValue().close();
            }
            return idle;
        });
    }

    private TrueNasConnection open(Integration integration) {
        URI uri = webSocketUri(integration.getUrl());
        String apiKey = httpClients.getCredential(integration, "password");
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("The TrueNAS API key is missing.");
        }
        return TrueNasConnection.open(jsonMapper, httpClients.buildHttpClient(integration), uri, apiKey, configurationOf(integration));
    }

    /** Editing an integration must not keep using a session opened with its old address or key. */
    private static int configurationOf(Integration integration) {
        return Objects.hash(integration.getUrl(), integration.getAuthCredentials(), integration.getSettings());
    }

    @PreDestroy
    void closeAll() {
        connections.values().forEach(TrueNasConnection::close);
        connections.clear();
    }
}
