package com.example.backend.application.service;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class OAuthLoginCodesTest {
    private Instant now = Instant.parse("2026-11-14T12:00:00Z");
    private final OAuthLoginCodes codes = new OAuthLoginCodes(new Clock() {
        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    });
    private final UUID user = UUID.randomUUID();

    @Test
    void aCodeWorksOnceAndCanBeLookedAtBeforeThat() {
        String code = codes.issue(user);

        assertTrue(code.length() >= 40);
        assertNotEquals(code, codes.issue(user));
        assertEquals(Optional.of(user), codes.peek(code));
        assertTrue(codes.consume(code));
        assertFalse(codes.consume(code));
        assertEquals(Optional.empty(), codes.peek(code));
    }

    @Test
    void aCodeExpiresAfterAMinute() {
        String code = codes.issue(user);
        now = now.plus(OAuthLoginCodes.LIFETIME).plusSeconds(1);

        assertEquals(Optional.empty(), codes.peek(code));
        assertFalse(codes.consume(code));
    }

    @Test
    void fiveWrongTwoStepCodesUseItUp() {
        String code = codes.issue(user);
        for (int i = 1; i < OAuthLoginCodes.MAX_TRIES; i++) {
            codes.failedTry(code);
            assertTrue(codes.peek(code).isPresent());
        }
        codes.failedTry(code);

        assertEquals(Optional.empty(), codes.peek(code));
    }

    @Test
    void unknownCodesFindNothing() {
        assertEquals(Optional.empty(), codes.peek(null));
        assertEquals(Optional.empty(), codes.peek("made-up"));
        assertFalse(codes.consume("made-up"));
    }
}
