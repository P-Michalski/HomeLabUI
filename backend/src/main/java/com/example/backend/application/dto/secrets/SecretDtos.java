package com.example.backend.application.dto.secrets;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The secret overview. Values of secrets never appear here: only which fields are set and how old they are. */
public final class SecretDtos {
    private SecretDtos() {
    }

    /**
     * One integration's secret.
     *
     * @param fields       names of the stored login fields, e.g. ["username", "password"]
     * @param expirySource MANUAL (entered by an administrator) or SERVICE (reported by the service); null when unknown
     * @param rotateBy     when the rotation policy wants a new secret; null without a policy
     * @param status       NONE, OK, ROTATION_DUE, ROTATION_OVERDUE, EXPIRING or EXPIRED
     * @param keyId        which encryption key protects the stored value
     */
    public record SecretInfo(UUID integrationId, String name, String type, String authType, List<String> fields,
                             ZonedDateTime changedAt, long ageDays, ZonedDateTime expiresAt, String expirySource,
                             Integer rotationDays, ZonedDateTime rotateBy, String status, String keyId) {
    }

    /** A new secret for an integration. Only the given fields change; it is tested before it is saved. */
    public record RotateRequest(@NotNull Map<String, String> credentials, LocalDate expiresOn) {
    }

    /**
     * How an integration's secret should be looked after.
     *
     * @param rotationDays replace it every this many days; null for no policy
     * @param expiresOn    when it stops working, if the service does not report it; null to clear
     */
    public record PolicyRequest(@Min(1) @Max(3650) Integer rotationDays, LocalDate expiresOn) {
    }

    /**
     * The encryption of stored secrets.
     *
     * @param currentKeyId  the key new values are written with
     * @param previousKeyIds keys that are only read, from ENCRYPTION_KEYS_PREVIOUS
     * @param values        stored values per key ID ("legacy" for the old unversioned format)
     */
    public record EncryptionStatus(String currentKeyId, List<String> previousKeyIds, Map<String, Long> values) {
    }

    /** What re-encrypting did: values written again with the current key, and values already on it. */
    public record ReencryptResult(long reencrypted, long alreadyCurrent, EncryptionStatus status) {
    }
}
