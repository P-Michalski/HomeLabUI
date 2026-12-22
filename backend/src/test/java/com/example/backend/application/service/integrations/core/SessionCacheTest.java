package com.example.backend.application.service.integrations.core;

import com.example.backend.domain.integrations.integration.Integration;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.client.HttpClientErrorException;

import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class SessionCacheTest {
    private final SessionCache sessions = new SessionCache();
    private final AtomicInteger logIns = new AtomicInteger();
    private final Integration integration = new Integration();

    @BeforeEach
    void setUp() {
        integration.setId(UUID.randomUUID());
    }

    private String logIn() {
        return "session-" + logIns.incrementAndGet();
    }

    private static HttpClientErrorException unauthorized() {
        return HttpClientErrorException.create(HttpStatus.UNAUTHORIZED, "", null, null, null);
    }

    @Test
    void keepsOneSessionForManyRequests() {
        assertEquals("session-1", sessions.call(integration, this::logIn, session -> session));
        assertEquals("session-1", sessions.call(integration, this::logIn, session -> session));
    }

    @Test
    void signsInAgainWhenTheSessionExpired() {
        assertEquals("session-2", sessions.call(integration, this::logIn, session -> {
            if (session.equals("session-1")) throw unauthorized();
            return session;
        }));
    }

    /** Vaultwarden's session lasts 20 minutes, and its requests go through guarded(), which rewrites the error. */
    @Test
    void signsInAgainWhenTheRefusalWasAlreadyTurnedIntoAMessage() {
        assertEquals("session-2", sessions.call(integration, this::logIn, session -> ApiResponses.guarded("Vaultwarden", () -> {
            if (session.equals("session-1")) throw unauthorized();
            return session;
        })));
    }

    @Test
    void triesAFailedSignInOnlyOnce() {
        assertThrows(IntegrationCallException.class, () -> sessions.call(integration, () -> {
            logIns.incrementAndGet();
            throw new IntegrationCallException("Wrong password.", IntegrationCallException.Reason.AUTH);
        }, session -> session));
        assertEquals(1, logIns.get());
    }

    @Test
    void keepsTheSessionWhenTheServiceIsUnreachable() {
        assertThrows(IntegrationCallException.class, () -> sessions.call(integration, this::logIn, session -> {
            throw new IntegrationCallException("Cannot reach it.", IntegrationCallException.Reason.UNREACHABLE);
        }));
        assertEquals("session-1", sessions.call(integration, this::logIn, session -> session));
    }
}
