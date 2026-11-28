package com.example.backend.application.service.secrets;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationAuthType;
import org.junit.jupiter.api.Test;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

class SecretServiceTest {
    private static final ZonedDateTime NOW = ZonedDateTime.of(2026, 11, 23, 12, 0, 0, 0, ZoneId.of("Europe/Warsaw"));

    private static Integration secret(ZonedDateTime changed, Integer rotationDays, ZonedDateTime expires) {
        return Integration.builder().name("Bazarr").authType(IntegrationAuthType.CUSTOM_HEADER)
                .credentialsChangedAt(changed).rotationDays(rotationDays).credentialsExpireAt(expires).build();
    }

    @Test
    void ranksExpiryAboveRotation() {
        assertEquals("OK", SecretService.status(secret(NOW.minusDays(10), null, null), NOW));
        assertEquals("OK", SecretService.status(secret(NOW.minusDays(10), 90, NOW.plusDays(200)), NOW));
        assertEquals("ROTATION_DUE", SecretService.status(secret(NOW.minusDays(80), 90, null), NOW));
        assertEquals("ROTATION_OVERDUE", SecretService.status(secret(NOW.minusDays(91), 90, null), NOW));
        assertEquals("EXPIRING", SecretService.status(secret(NOW.minusDays(91), 90, NOW.plusDays(3)), NOW));
        assertEquals("EXPIRED", SecretService.status(secret(NOW.minusDays(1), 90, NOW.minusMinutes(1)), NOW));
    }

    @Test
    void hasNothingToSayAboutAnIntegrationWithoutASecret() {
        Integration open = Integration.builder().name("Prometheus").authType(IntegrationAuthType.NONE).rotationDays(1)
                .credentialsChangedAt(NOW.minusYears(1)).build();

        assertEquals("NONE", SecretService.status(open, NOW));
        assertTrue(SecretService.problem(open, NOW).isEmpty());
    }

    @Test
    void reportsExpiredExpiringAndOverdueSecretsButNotDueOnes() {
        assertEquals(new SecretService.SecretProblem("bad", "The secret of Bazarr has expired", "Expired 2026-11-20"),
                SecretService.problem(secret(NOW.minusDays(5), null, NOW.minusDays(3)), NOW).orElseThrow());
        assertEquals("warning", SecretService.problem(secret(NOW.minusDays(5), null, NOW.plusDays(10)), NOW).orElseThrow().severity());
        assertEquals("Due 2026-11-13", SecretService.problem(secret(NOW.minusDays(100), 90, null), NOW).orElseThrow().detail());
        assertTrue(SecretService.problem(secret(NOW.minusDays(80), 90, null), NOW).isEmpty());
    }

    @Test
    void readsHomeboxKeysAndPicksTheOneThatWasJustUsed() {
        Optional<ZonedDateTime> expiry = ServiceKeyExpiryReaders.homeboxExpiry(List.of(
                Map.of("name", "old", "expiresAt", "2026-12-01T00:00:00Z", "lastUsedAt", "2026-11-01T10:00:00Z"),
                Map.of("name", "HomeLabUI", "expiresAt", "2028-11-22T00:00:00Z", "lastUsedAt", "2026-11-23T20:01:53.27Z")));

        assertEquals(2028, expiry.orElseThrow().getYear());
        assertTrue(ServiceKeyExpiryReaders.homeboxExpiry(List.of()).isEmpty());
    }

    @Test
    void readsHeadscaleKeysByTheirPrefix() {
        List<Map<String, Object>> keys = List.of(
                Map.of("prefix", "hskey-api-other_prefix-***", "expiration", "2026-12-01T00:00:00Z"),
                Map.of("prefix", "hskey-api-ouWb_rlHbaan-***", "expiration", "2027-11-15T14:19:35.511471086Z"),
                Map.of("prefix", "Ab12Cd", "expiration", "0001-01-01T00:00:00Z"));

        assertEquals(2027, ServiceKeyExpiryReaders.headscaleExpiry(keys, "hskey-api-ouWb_rlHbaan-secretpart").orElseThrow().getYear());
        assertTrue(ServiceKeyExpiryReaders.headscaleExpiry(keys, "Ab12Cd.secret").isEmpty(), "the zero time means it never expires");
        assertTrue(ServiceKeyExpiryReaders.headscaleExpiry(keys, "unknown").isEmpty());
        assertTrue(ServiceKeyExpiryReaders.headscaleExpiry(keys, null).isEmpty());
    }
}
