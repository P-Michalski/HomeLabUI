package com.example.backend.application.service.integrations.core;

import com.example.backend.domain.integrations.integration.Integration;
import org.springframework.web.client.HttpClientErrorException;

import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.function.Supplier;

/**
 * Keeps one login session per integration for services that have no permanent API keys.
 * A dashboard refreshes many widgets at once, and these services limit how many sessions can exist.
 */
public final class SessionCache {
    private record Session(String value, int configuration) {
    }

    private final Map<UUID, Session> sessions = new ConcurrentHashMap<>();

    /** Editing an integration must not keep using a session opened for its old address or login. */
    private static int configurationOf(Integration integration) {
        return Objects.hash(integration.getUrl(), integration.getAuthCredentials(), integration.getSettings());
    }

    private String session(Integration integration, Supplier<String> logIn) {
        if (integration.getId() == null) {
            return logIn.get();
        }
        int configuration = configurationOf(integration);
        // compute() lets widgets refreshing together wait for a single login instead of each opening a session.
        return sessions.compute(integration.getId(), (id, current) ->
                current != null && current.configuration() == configuration ? current : new Session(logIn.get(), configuration)).value();
    }

    /** Runs the request with the current session, signing in again once if the service no longer accepts it. */
    public <T> T call(Integration integration, Supplier<String> logIn, Function<String, T> request) {
        try {
            return request.apply(session(integration, logIn));
        } catch (HttpClientErrorException.Unauthorized | HttpClientErrorException.Forbidden e) {
            if (integration.getId() != null) {
                sessions.remove(integration.getId());
            }
            return request.apply(session(integration, logIn));
        }
    }
}
