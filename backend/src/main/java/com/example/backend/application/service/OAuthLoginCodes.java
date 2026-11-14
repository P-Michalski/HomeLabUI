package com.example.backend.application.service;

import org.springframework.stereotype.Component;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * One-time codes that finish a GitHub or Google sign-in. The provider sends the browser back with a code in the
 * address instead of an access token: the code works once, for a minute, and only from the app, which exchanges it
 * with a POST. A wrong two-step code uses up one of five tries.
 */
@Component
public class OAuthLoginCodes {
    static final Duration LIFETIME = Duration.ofSeconds(60);
    static final int MAX_TRIES = 5;
    private static final SecureRandom RANDOM = new SecureRandom();

    private record Pending(UUID userId, Instant expires, int tries) {
    }

    private final Map<String, Pending> codes = new ConcurrentHashMap<>();
    private final Clock clock;

    public OAuthLoginCodes() {
        this(Clock.systemUTC());
    }

    OAuthLoginCodes(Clock clock) {
        this.clock = clock;
    }

    public String issue(UUID userId) {
        dropExpired();
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String code = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        codes.put(code, new Pending(userId, clock.instant().plus(LIFETIME), 0));
        return code;
    }

    /** The user a code belongs to, without using it up, so a second step (the two-step code) can follow. */
    public Optional<UUID> peek(String code) {
        Pending pending = code == null ? null : codes.get(code);
        if (pending == null || pending.expires().isBefore(clock.instant())) {
            if (code != null) codes.remove(code);
            return Optional.empty();
        }
        return Optional.of(pending.userId());
    }

    /** Counts a failed two-step code; the code stops working after the fifth. */
    public void failedTry(String code) {
        codes.computeIfPresent(code, (key, pending) -> pending.tries() + 1 >= MAX_TRIES ? null
                : new Pending(pending.userId(), pending.expires(), pending.tries() + 1));
    }

    /** Uses the code up. Returns false if it was already used or has expired. */
    public boolean consume(String code) {
        Pending pending = code == null ? null : codes.remove(code);
        return pending != null && !pending.expires().isBefore(clock.instant());
    }

    private void dropExpired() {
        Instant now = clock.instant();
        codes.values().removeIf(pending -> pending.expires().isBefore(now));
    }
}
