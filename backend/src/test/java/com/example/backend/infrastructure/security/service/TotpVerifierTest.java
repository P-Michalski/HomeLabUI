package com.example.backend.infrastructure.security.service;

import dev.samstevens.totp.code.DefaultCodeGenerator;
import dev.samstevens.totp.secret.DefaultSecretGenerator;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.OptionalLong;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TotpVerifierTest {
    private static final String SECRET = new DefaultSecretGenerator().generate();
    private static final Instant NOW = Instant.parse("2026-11-14T10:00:10Z");
    private static final long STEP = NOW.getEpochSecond() / 30;

    private final TotpVerifier verifier = new TotpVerifier(Clock.fixed(NOW, ZoneOffset.UTC));

    private static String codeAt(long step) throws Exception {
        return new DefaultCodeGenerator().generate(SECRET, step);
    }

    @Test
    void aCurrentCodeMatchesItsTimeStep() throws Exception {
        assertEquals(OptionalLong.of(STEP), verifier.matchingStep(SECRET, codeAt(STEP), null));
    }

    @Test
    void oneStepOfClockDriftIsAllowedEitherWay() throws Exception {
        assertEquals(OptionalLong.of(STEP - 1), verifier.matchingStep(SECRET, codeAt(STEP - 1), null));
        assertEquals(OptionalLong.of(STEP + 1), verifier.matchingStep(SECRET, codeAt(STEP + 1), null));
        assertTrue(verifier.matchingStep(SECRET, codeAt(STEP - 3), null).isEmpty());
    }

    @Test
    void aCodeCannotBeUsedTwice() throws Exception {
        String code = codeAt(STEP);

        assertTrue(verifier.matchingStep(SECRET, code, STEP).isEmpty());
        assertTrue(verifier.matchingStep(SECRET, codeAt(STEP - 1), STEP).isEmpty());
        assertEquals(OptionalLong.of(STEP + 1), verifier.matchingStep(SECRET, codeAt(STEP + 1), STEP));
    }

    @Test
    void malformedCodesAreRefused() {
        assertTrue(verifier.matchingStep(SECRET, "12345", null).isEmpty());
        assertTrue(verifier.matchingStep(SECRET, "abcdef", null).isEmpty());
        assertTrue(verifier.matchingStep(SECRET, null, null).isEmpty());
        assertTrue(verifier.matchingStep(null, "123456", null).isEmpty());
    }
}
