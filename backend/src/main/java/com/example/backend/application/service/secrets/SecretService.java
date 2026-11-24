package com.example.backend.application.service.secrets;

import com.example.backend.application.dto.secrets.SecretDtos.SecretInfo;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.integrations.IntegrationService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationAuthType;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Looks after the secrets of the integrations: how old each one is, when it expires (entered by an administrator or
 * read from the service), and when a rotation policy wants it replaced. Secrets that expire or are due are reported
 * in the problem log by the integration watcher, and replaced through {@link IntegrationService#rotateSecret}.
 */
@Slf4j
@Service
public class SecretService {
    /** A secret that expires within this many days is a warning; one that already expired is an error. */
    public static final int EXPIRY_WARNING_DAYS = 14;
    /** A rotation that falls due within this many days is shown as due on the Secrets page. */
    public static final int ROTATION_WARNING_DAYS = 14;
    public static final String SOURCE = "SECRET";

    private final IntegrationRepository integrations;
    private final IntegrationService integrationService;
    private final EncryptionKeyService keys;
    private final AuditService audit;
    private final Map<com.example.backend.domain.integrations.integration.IntegrationType, CredentialExpiryReader> readers;
    private Clock clock = Clock.systemDefaultZone();

    public SecretService(IntegrationRepository integrations, IntegrationService integrationService, EncryptionKeyService keys,
                         AuditService audit, List<CredentialExpiryReader> readers) {
        this.integrations = integrations;
        this.integrationService = integrationService;
        this.keys = keys;
        this.audit = audit;
        this.readers = readers.stream().collect(Collectors.toMap(CredentialExpiryReader::type, Function.identity()));
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    /**
     * The state of a secret, worst first: EXPIRED, EXPIRING, ROTATION_OVERDUE, ROTATION_DUE, OK; NONE for an
     * integration without one.
     */
    public static String status(Integration integration, ZonedDateTime now) {
        if (integration.getAuthType() == null || integration.getAuthType() == IntegrationAuthType.NONE) return "NONE";
        ZonedDateTime expires = integration.getCredentialsExpireAt();
        if (expires != null && !expires.isAfter(now)) return "EXPIRED";
        if (expires != null && expires.isBefore(now.plusDays(EXPIRY_WARNING_DAYS))) return "EXPIRING";
        ZonedDateTime rotateBy = rotateBy(integration);
        if (rotateBy != null && !rotateBy.isAfter(now)) return "ROTATION_OVERDUE";
        if (rotateBy != null && rotateBy.isBefore(now.plusDays(ROTATION_WARNING_DAYS))) return "ROTATION_DUE";
        return "OK";
    }

    static ZonedDateTime rotateBy(Integration integration) {
        if (integration.getRotationDays() == null || integration.getCredentialsChangedAt() == null) return null;
        return integration.getCredentialsChangedAt().plusDays(integration.getRotationDays());
    }

    public List<SecretInfo> inventory() {
        ZonedDateTime now = ZonedDateTime.now(clock);
        Map<UUID, String> keyIds = keys.integrationKeyIds();
        return integrations.findAll().stream()
                .sorted(Comparator.comparingInt((Integration integration) -> severityRank(status(integration, now)))
                        .thenComparing(Integration::getName, String.CASE_INSENSITIVE_ORDER))
                .map(integration -> info(integration, now, keyIds.get(integration.getId())))
                .toList();
    }

    private SecretInfo info(Integration integration, ZonedDateTime now, String keyId) {
        ZonedDateTime changed = integration.getCredentialsChangedAt();
        return new SecretInfo(integration.getId(), integration.getName(), integration.getType().name(),
                integration.getAuthType() == null ? null : integration.getAuthType().name(),
                integrationService.credentialFields(integration), changed,
                changed == null ? 0 : Math.max(0, ChronoUnit.DAYS.between(changed, now)),
                integration.getCredentialsExpireAt(), integration.getCredentialsExpirySource(), integration.getRotationDays(),
                rotateBy(integration), status(integration, now), keyId);
    }

    private static int severityRank(String status) {
        return switch (status) {
            case "EXPIRED" -> 0;
            case "EXPIRING" -> 1;
            case "ROTATION_OVERDUE" -> 2;
            case "ROTATION_DUE" -> 3;
            case "OK" -> 4;
            default -> 5;
        };
    }

    /**
     * Sets the rotation policy and, for services that do not report it, the expiry. An expiry the service reports is
     * kept: the next refresh would bring it back anyway.
     */
    @Transactional
    public SecretInfo updatePolicy(UUID id, Integer rotationDays, LocalDate expiresOn) {
        Integration integration = integrations.findById(id).orElseThrow(() -> new IllegalStateException("Integration not found."));
        integration.setRotationDays(rotationDays);
        if (!"SERVICE".equals(integration.getCredentialsExpirySource())) {
            integration.setCredentialsExpireAt(expiresOn == null ? null : endOf(expiresOn));
            integration.setCredentialsExpirySource(expiresOn == null ? null : "MANUAL");
        }
        Integration saved = integrations.save(integration);
        audit.record(AuditAction.SECRET_POLICY_CHANGED, true, saved.getName(),
                (rotationDays == null ? "no rotation" : "rotate every " + rotationDays + " days") + (expiresOn == null ? "" : ", expires " + expiresOn));
        return info(saved, ZonedDateTime.now(clock), keys.integrationKeyIds().get(id));
    }

    /** Not one transaction: when the service refuses the new secret, the refusal stays in the audit log. */
    public SecretInfo rotate(UUID id, Map<String, String> credentials, LocalDate expiresOn) {
        Integration rotated = integrationService.rotateSecret(id, credentials, expiresOn == null ? null : endOf(expiresOn));
        refreshExpiry(rotated);
        return info(integrations.save(rotated), ZonedDateTime.now(clock), keys.integrationKeyIds().get(id));
    }

    private ZonedDateTime endOf(LocalDate day) {
        return day.atTime(LocalTime.of(23, 59)).atZone(clock.getZone());
    }

    /** Reads the expiry of every key whose service reports it; daily, and when the Secrets page asks. */
    @Scheduled(initialDelayString = "PT2M", fixedDelayString = "PT24H")
    @Transactional
    public int refreshExpiries() {
        int updated = 0;
        for (Integration integration : integrations.findAllByIsActiveTrue()) {
            if (readers.containsKey(integration.getType()) && refreshExpiry(integration)) {
                integrations.save(integration);
                updated++;
            }
        }
        return updated;
    }

    /** True when the service reported an expiry that differs from the stored one. */
    private boolean refreshExpiry(Integration integration) {
        CredentialExpiryReader reader = readers.get(integration.getType());
        if (reader == null) return false;
        try {
            Optional<ZonedDateTime> expires = reader.expiresAt(integration);
            ZonedDateTime value = expires.orElse(null);
            String source = expires.isPresent() ? "SERVICE" : null;
            if ("MANUAL".equals(integration.getCredentialsExpirySource()) && value == null) return false;
            if (Objects.equals(integration.getCredentialsExpireAt(), value) && Objects.equals(integration.getCredentialsExpirySource(), source)) return false;
            integration.setCredentialsExpireAt(value);
            integration.setCredentialsExpirySource(source);
            return true;
        } catch (RuntimeException e) {
            log.info("Could not read the key expiry of {}: {}", integration.getName(), e.getMessage());
            return false;
        }
    }

    /** A problem about a secret, for the problem log. */
    public record SecretProblem(String severity, String title, String detail) {
    }

    /** What the problem log should say about an integration's secret: it expired, expires soon, or is due. */
    public static Optional<SecretProblem> problem(Integration integration, ZonedDateTime now) {
        String name = integration.getName();
        return switch (status(integration, now)) {
            case "EXPIRED" -> Optional.of(new SecretProblem("bad", "The secret of " + name + " has expired",
                    "Expired " + integration.getCredentialsExpireAt().toLocalDate()));
            case "EXPIRING" -> Optional.of(new SecretProblem("warning", "The secret of " + name + " expires soon",
                    "Expires " + integration.getCredentialsExpireAt().toLocalDate()));
            case "ROTATION_OVERDUE" -> Optional.of(new SecretProblem("warning", "The secret of " + name + " is due for rotation",
                    "Due " + Objects.requireNonNull(rotateBy(integration)).toLocalDate()));
            default -> Optional.empty();
        };
    }
}
