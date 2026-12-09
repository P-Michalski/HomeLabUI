package com.example.backend.application.service;

import com.example.backend.application.dto.auth.PasskeyDtos.*;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.user.Passkey;
import com.example.backend.domain.user.PasskeyRepository;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.webauthn4j.WebAuthnManager;
import com.webauthn4j.converter.AttestedCredentialDataConverter;
import com.webauthn4j.converter.exception.DataConversionException;
import com.webauthn4j.converter.util.ObjectConverter;
import com.webauthn4j.credential.CredentialRecordImpl;
import com.webauthn4j.data.*;
import com.webauthn4j.data.attestation.authenticator.AttestedCredentialData;
import com.webauthn4j.data.attestation.authenticator.AuthenticatorData;
import com.webauthn4j.data.attestation.statement.COSEAlgorithmIdentifier;
import com.webauthn4j.data.attestation.statement.NoneAttestationStatement;
import com.webauthn4j.data.client.Origin;
import com.webauthn4j.data.client.challenge.DefaultChallenge;
import com.webauthn4j.server.ServerProperty;
import com.webauthn4j.verifier.exception.MaliciousCounterValueException;
import com.webauthn4j.verifier.exception.VerificationException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.nio.ByteBuffer;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * Passkeys (WebAuthn): adding them to an account and signing in with them, without a password.
 * <p>
 * The server hands out a random challenge, the browser has the authenticator sign it, and webauthn4j checks the
 * signature, the origin, the relying party and that the user was verified (PIN, fingerprint or face). A passkey
 * is therefore a complete sign-in on its own: something the user has (the device) and is or knows (the unlock).
 * Challenges live in memory for five minutes and are used once.
 */
@Slf4j
@Service
public class PasskeyService {
    static final Duration CHALLENGE_LIFETIME = Duration.ofMinutes(5);
    static final long TIMEOUT_MILLIS = 120_000;
    static final int MAX_PASSKEYS = 20;
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    /** ES256 (most authenticators), EdDSA and RS256 (Windows Hello). */
    private static final List<COSEAlgorithmIdentifier> ALGORITHMS = List.of(
            COSEAlgorithmIdentifier.ES256, COSEAlgorithmIdentifier.EdDSA, COSEAlgorithmIdentifier.RS256);

    /** A challenge waiting for its answer; securityKey when it is for adding a hardware security key. */
    private record Pending(byte[] challenge, UUID userId, Instant expiresAt, boolean securityKey) {
    }

    private final PasskeyRepository passkeys;
    private final UserRepository users;
    private final AuditService audit;
    private final JsonMapper jsonMapper;
    private final WebAuthnManager webAuthn = WebAuthnManager.createNonStrictWebAuthnManager();
    private final AttestedCredentialDataConverter credentialConverter = new AttestedCredentialDataConverter(new ObjectConverter());
    private final Map<String, Pending> challenges = new ConcurrentHashMap<>();
    private final String rpId;
    private final String rpName;
    private final Set<Origin> origins;
    private Clock clock = Clock.systemUTC();

    public PasskeyService(PasskeyRepository passkeys, UserRepository users, AuditService audit, JsonMapper jsonMapper,
                          @Value("${app.frontend-url:http://localhost:4200}") String frontendUrl,
                          @Value("${app.cors.allowed-origins:}") String allowedOrigins,
                          @Value("${app.passkeys.rp-id:}") String rpId,
                          @Value("${app.name:HomelabUI}") String appName) {
        this.passkeys = passkeys;
        this.users = users;
        this.audit = audit;
        this.jsonMapper = jsonMapper;
        this.rpId = rpId == null || rpId.isBlank() ? URI.create(frontendUrl).getHost() : rpId.trim();
        this.rpName = appName;
        this.origins = originsOf(frontendUrl, allowedOrigins);
    }

    /** The addresses the app is opened from: a passkey only works on the site it was made for. */
    static Set<Origin> originsOf(String frontendUrl, String allowedOrigins) {
        Set<Origin> result = new LinkedHashSet<>();
        for (String origin : (frontendUrl + "," + Objects.toString(allowedOrigins, "")).split(",")) {
            String trimmed = origin.trim().replaceAll("/+$", "");
            if (!trimmed.isEmpty() && !"*".equals(trimmed)) result.add(new Origin(trimmed));
        }
        return result;
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    String rpId() {
        return rpId;
    }

    // Adding a passkey

    public CreationOptions registrationOptions(User user) {
        return registrationOptions(user, false);
    }

    /**
     * The options for adding a passkey. With securityKey the browser asks for a roaming authenticator, such as a
     * YubiKey on USB or NFC, instead of the device's own (Windows Hello, Touch ID) or a password manager. The key
     * keeps the credential on itself and is unlocked with its PIN, so it signs in on its own, like any passkey.
     */
    public CreationOptions registrationOptions(User user, boolean securityKey) {
        if (passkeys.countByUserId(user.getId()) >= MAX_PASSKEYS) {
            throw new IllegalStateException("An account can have at most " + MAX_PASSKEYS + " passkeys.");
        }
        byte[] challenge = newChallenge("register:" + user.getId(), user.getId(), securityKey);
        List<CredentialDescriptor> existing = passkeys.findByUserIdOrderByCreatedAtAsc(user.getId()).stream()
                .map(passkey -> new CredentialDescriptor("public-key", passkey.getCredentialId(), transports(passkey)))
                .toList();
        String displayName = joinNonBlank(user.getFirstName(), user.getLastName());
        return new CreationOptions(B64.encodeToString(challenge), new RelyingParty(rpId, rpName),
                new UserEntity(B64.encodeToString(userHandle(user.getId())), user.getUsername(), displayName.isBlank() ? user.getUsername() : displayName),
                ALGORITHMS.stream().map(alg -> new CredentialParameter("public-key", alg.getValue())).toList(),
                TIMEOUT_MILLIS, "none",
                new AuthenticatorSelection("required", true, "required", securityKey ? "cross-platform" : null), existing,
                securityKey ? List.of("security-key") : List.of());
    }

    @Transactional
    public PasskeyInfo register(User user, String name, Map<String, Object> credential) {
        Pending pending = takeChallenge("register:" + user.getId());
        if (pending == null) throw new IllegalStateException("The passkey request has expired. Try again.");
        RegistrationData data;
        try {
            data = webAuthn.verifyRegistrationResponseJSON(jsonMapper.writeValueAsString(credential), new RegistrationParameters(
                    serverProperty(pending.challenge()),
                    ALGORITHMS.stream().map(alg -> new PublicKeyCredentialParameters(PublicKeyCredentialType.PUBLIC_KEY, alg)).toList(),
                    true, true));
        } catch (VerificationException | DataConversionException | IllegalArgumentException e) {
            log.info("Passkey registration rejected for {}: {}", user.getUsername(), e.getMessage());
            throw new IllegalStateException("The passkey could not be verified.");
        }
        AuthenticatorData<?> authenticatorData = Objects.requireNonNull(data.getAttestationObject()).getAuthenticatorData();
        AttestedCredentialData attested = Objects.requireNonNull(authenticatorData.getAttestedCredentialData());
        String credentialId = B64.encodeToString(attested.getCredentialId());
        if (passkeys.findByCredentialId(credentialId).isPresent()) {
            throw new IllegalStateException("This passkey is already added.");
        }
        Set<AuthenticatorTransport> transports = data.getTransports() == null ? Set.of() : data.getTransports();
        Passkey saved = passkeys.save(Passkey.builder()
                .user(users.getReferenceById(user.getId()))
                .credentialId(credentialId)
                .attestedCredentialData(credentialConverter.convert(attested))
                .signCount(authenticatorData.getSignCount())
                .transports(transports.stream().map(AuthenticatorTransport::getValue).sorted().collect(Collectors.joining(",")))
                .uvInitialized(authenticatorData.isFlagUV())
                .securityKey(pending.securityKey())
                .backupEligible(authenticatorData.isFlagBE())
                .backupState(authenticatorData.isFlagBS())
                .name(name.trim())
                .createdAt(ZonedDateTime.now(clock))
                .build());
        audit.recordFor(user, AuditAction.PASSKEY_ADDED, true, null, saved.getName());
        return info(saved);
    }

    // Signing in

    public LoginOptions loginOptions() {
        String challengeId = B64.encodeToString(randomBytes(18));
        byte[] challenge = newChallenge("login:" + challengeId, null, false);
        return new LoginOptions(challengeId, new RequestOptions(B64.encodeToString(challenge), rpId, TIMEOUT_MILLIS, "required"));
    }

    /**
     * Checks a sign-in and returns whose passkey signed it. Every failure reads the same to the caller, so a
     * response does not tell which passkeys exist.
     */
    @Transactional
    public User authenticate(String challengeId, Map<String, Object> credential) {
        Pending pending = takeChallenge("login:" + challengeId);
        if (pending == null) throw new BadCredentialsException("The passkey sign-in has expired. Try again.");
        Passkey passkey = null;
        try {
            AuthenticationData data = webAuthn.parseAuthenticationResponseJSON(jsonMapper.writeValueAsString(credential));
            passkey = passkeys.findByCredentialId(B64.encodeToString(data.getCredentialId()))
                    .orElseThrow(() -> new BadCredentialsException("Unknown passkey"));
            User user = passkey.getUser();
            if (data.getUserHandle() != null && !Arrays.equals(data.getUserHandle(), userHandle(user.getId()))) {
                throw new BadCredentialsException("The passkey belongs to another account");
            }
            CredentialRecordImpl record = new CredentialRecordImpl(new NoneAttestationStatement(), passkey.isUvInitialized(),
                    passkey.getBackupEligible(), passkey.getBackupState(), passkey.getSignCount(),
                    credentialConverter.convert(passkey.getAttestedCredentialData()), null, null, null, transportSet(passkey));
            webAuthn.verify(data, new AuthenticationParameters(serverProperty(pending.challenge()), record,
                    List.of(data.getCredentialId()), true, true));
            AuthenticatorData<?> authenticatorData = Objects.requireNonNull(data.getAuthenticatorData());
            long count = authenticatorData.getSignCount();
            if (clonedAuthenticator(passkey.getSignCount(), count)) throw new MaliciousCounterValueException("Counter did not go up");
            passkey.setSignCount(count);
            passkey.setBackupState(authenticatorData.isFlagBS());
            passkey.setLastUsedAt(ZonedDateTime.now(clock));
            passkeys.save(passkey);
            return user;
        } catch (MaliciousCounterValueException e) {
            // webauthn4j checks the counter too; either way two copies of the key are in use.
            audit.recordFor(passkey.getUser(), AuditAction.LOGIN_FAILED, false, null, "passkey counter went back; possibly cloned: " + passkey.getName());
            throw new BadCredentialsException("The passkey could not be verified.");
        } catch (VerificationException | DataConversionException | IllegalArgumentException e) {
            log.info("Passkey sign-in rejected: {}", e.getMessage());
            throw new BadCredentialsException("The passkey could not be verified.");
        }
    }

    /**
     * Authenticators that count signatures must count up. A counter that stays or goes back means two copies of
     * the key are in use. Authenticators that do not count (synced passkeys) always send 0.
     */
    static boolean clonedAuthenticator(long stored, long received) {
        return (stored != 0 || received != 0) && received <= stored;
    }

    // Managing

    public List<PasskeyInfo> list(UUID userId) {
        return passkeys.findByUserIdOrderByCreatedAtAsc(userId).stream().map(PasskeyService::info).toList();
    }

    @Transactional
    public PasskeyInfo rename(User user, UUID id, String name) {
        Passkey passkey = passkeys.findByIdAndUserId(id, user.getId()).orElseThrow(() -> new IllegalStateException("Passkey not found."));
        passkey.setName(name.trim());
        return info(passkeys.save(passkey));
    }

    /** Removes a passkey; not the last way to sign in in two steps when the administrator requires one. */
    @Transactional
    public void delete(User user, UUID id) {
        Passkey passkey = passkeys.findByIdAndUserId(id, user.getId()).orElseThrow(() -> new IllegalStateException("Passkey not found."));
        if (user.isTwoStepRequired() && !user.isMfaEnabled() && passkeys.countByUserId(user.getId()) <= 1) {
            throw new IllegalStateException("Your administrator requires two-step login. Add another passkey or an authenticator app first.");
        }
        passkeys.delete(passkey);
        audit.recordFor(user, AuditAction.PASSKEY_REMOVED, true, null, passkey.getName());
    }

    // Helpers

    private ServerProperty serverProperty(byte[] challenge) {
        return ServerProperty.builder().origins(origins).rpId(rpId).challenge(new DefaultChallenge(challenge)).build();
    }

    private byte[] newChallenge(String key, UUID userId, boolean securityKey) {
        Instant now = clock.instant();
        challenges.values().removeIf(pending -> pending.expiresAt().isBefore(now));
        byte[] challenge = randomBytes(32);
        challenges.put(key, new Pending(challenge, userId, now.plus(CHALLENGE_LIFETIME), securityKey));
        return challenge;
    }

    /** Takes a challenge out, so it works once; null when there is none or it has expired. */
    private Pending takeChallenge(String key) {
        Pending pending = challenges.remove(key);
        return pending == null || pending.expiresAt().isBefore(clock.instant()) ? null : pending;
    }

    private static byte[] randomBytes(int length) {
        byte[] bytes = new byte[length];
        RANDOM.nextBytes(bytes);
        return bytes;
    }

    /** The WebAuthn user handle: the account's ID as 16 bytes. It carries no personal data. */
    static byte[] userHandle(UUID userId) {
        return ByteBuffer.allocate(16).putLong(userId.getMostSignificantBits()).putLong(userId.getLeastSignificantBits()).array();
    }

    private static List<String> transports(Passkey passkey) {
        return passkey.getTransports() == null || passkey.getTransports().isBlank() ? List.of() : List.of(passkey.getTransports().split(","));
    }

    private static Set<AuthenticatorTransport> transportSet(Passkey passkey) {
        return transports(passkey).stream().map(AuthenticatorTransport::create).collect(Collectors.toSet());
    }

    private static PasskeyInfo info(Passkey passkey) {
        return new PasskeyInfo(passkey.getId(), passkey.getName(), passkey.getCreatedAt(), passkey.getLastUsedAt(),
                passkey.getBackupState(), transports(passkey), passkey.isSecurityKey());
    }

    private static String joinNonBlank(String... parts) {
        return Arrays.stream(parts).filter(part -> part != null && !part.isBlank()).collect(Collectors.joining(" "));
    }

}
