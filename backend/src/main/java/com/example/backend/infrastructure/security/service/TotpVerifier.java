package com.example.backend.infrastructure.security.service;

import dev.samstevens.totp.code.CodeGenerator;
import dev.samstevens.totp.code.DefaultCodeGenerator;
import dev.samstevens.totp.exceptions.CodeGenerationException;
import org.springframework.stereotype.Component;

import java.security.MessageDigest;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.OptionalLong;

/**
 * Checks 6-digit TOTP codes (RFC 6238, 30-second steps) and tells which time step matched, so that a code can be
 * refused the second time it is used. One step of clock drift either way is allowed, as authenticator apps expect.
 */
@Component
public class TotpVerifier {
    private static final int PERIOD_SECONDS = 30;
    private static final int ALLOWED_DRIFT = 1;

    private final CodeGenerator generator = new DefaultCodeGenerator();
    private final Clock clock;

    public TotpVerifier() {
        this(Clock.systemUTC());
    }

    TotpVerifier(Clock clock) {
        this.clock = clock;
    }

    /** The time step the code belongs to, if it is valid now and comes after the last step used. */
    public OptionalLong matchingStep(String secret, String code, Long lastUsedStep) {
        if (secret == null || code == null || !code.matches("\\d{6}")) {
            return OptionalLong.empty();
        }
        long now = clock.instant().getEpochSecond() / PERIOD_SECONDS;
        for (long step = now - ALLOWED_DRIFT; step <= now + ALLOWED_DRIFT; step++) {
            if (lastUsedStep != null && step <= lastUsedStep) {
                continue;
            }
            try {
                String expected = generator.generate(secret, step);
                if (MessageDigest.isEqual(expected.getBytes(StandardCharsets.US_ASCII), code.getBytes(StandardCharsets.US_ASCII))) {
                    return OptionalLong.of(step);
                }
            } catch (CodeGenerationException e) {
                return OptionalLong.empty();
            }
        }
        return OptionalLong.empty();
    }
}
