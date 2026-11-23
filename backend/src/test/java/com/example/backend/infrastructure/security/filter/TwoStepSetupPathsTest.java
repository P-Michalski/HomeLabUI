package com.example.backend.infrastructure.security.filter;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TwoStepSetupPathsTest {

    @Test
    void letsAnAccountThatMustSetUpTwoStepLoginReachOnlyItsSecuritySettings() {
        for (String path : new String[]{"/api/users/me", "/api/users/me/mfa/setup", "/api/users/me/mfa/enable", "/api/users/me/passkeys",
                "/api/users/me/passkeys/options", "/api/users/me/passkeys/0b8f", "/api/users/me/sessions", "/api/users/me/theme",
                "/api/auth/logout", "/api/users/me/security-events"}) {
            assertTrue(JwtAuthenticationFilter.allowedDuringTwoStepSetup(path), path);
        }
        for (String path : new String[]{"/api/dashboard/boards", "/api/integrations", "/api/users", "/api/users/7/access",
                "/api/users/me/../../integrations", "/api/users/meow", "/api/problems/open", null}) {
            assertFalse(JwtAuthenticationFilter.allowedDuringTwoStepSetup(path), String.valueOf(path));
        }
    }
}
