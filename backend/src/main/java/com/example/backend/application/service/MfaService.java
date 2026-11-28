package com.example.backend.application.service;

import com.example.backend.application.dto.user.mfa.MfaStatusResponse;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.user.MfaBackupCode;
import com.example.backend.domain.user.MfaBackupCodeRepository;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.security.service.TotpVerifier;
import dev.samstevens.totp.qr.QrData;
import dev.samstevens.totp.secret.SecretGenerator;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.OptionalLong;

/**
 * Two-step login with an authenticator app (TOTP). Each code is accepted once. Ten one-time backup codes, shown
 * when two-step login is turned on, let the user in if the phone is lost; the server keeps only their hashes.
 */
@Service
@RequiredArgsConstructor
public class MfaService {
    static final int BACKUP_CODE_COUNT = 10;
    /** No 0/o, 1/l/i: backup codes are often copied by hand. */
    private static final String BACKUP_ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";
    private static final SecureRandom RANDOM = new SecureRandom();

    /** How a login code was accepted. */
    public enum CodeCheck {
        AUTHENTICATOR,
        BACKUP_CODE,
        INVALID
    }

    @Value("${app.name:HomelabUI}")
    private String appName;

    private final SecretGenerator secretGenerator;
    private final TotpVerifier totpVerifier;
    private final UserRepository userRepository;
    private final MfaBackupCodeRepository backupCodes;
    private final PasswordEncoder passwordEncoder;
    private final AuditService audit;

    private User user(String username) {
        return userRepository.findByUsername(username).orElseThrow(() -> new IllegalStateException("User not found"));
    }

    public MfaStatusResponse status(String username) {
        User user = user(username);
        return new MfaStatusResponse(user.isMfaEnabled(), user.isMfaEnabled() ? backupCodes.countByUserIdAndUsedAtIsNull(user.getId()) : 0);
    }

    /** Starts setting up two-step login with a new secret. Refused while it is on, so the secret cannot be read again. */
    @Transactional
    public String generateQrCodeUri(String username) {
        User user = user(username);
        if (user.isMfaEnabled()) {
            throw new IllegalStateException("Two-step login is already on. Turn it off first to set up a new device.");
        }
        user.setMfaSecret(secretGenerator.generate());
        user.setMfaLastStep(null);
        userRepository.save(user);

        return new QrData.Builder()
                .label(user.getEmail())
                .secret(user.getMfaSecret())
                .issuer(appName)
                .digits(6)
                .period(30)
                .build()
                .getUri();
    }

    /** Turns two-step login on after a code from the app proves it was set up, and returns the first backup codes. */
    @Transactional
    public List<String> enableMfa(String username, String code) {
        User user = user(username);
        if (user.isMfaEnabled()) {
            throw new IllegalStateException("Two-step login is already on.");
        }
        if (user.getMfaSecret() == null || user.getMfaSecret().isEmpty()) {
            throw new IllegalStateException("Start the setup first.");
        }
        if (!acceptAuthenticatorCode(user, code)) {
            throw new IllegalStateException("Invalid code. Check that the clock on the phone is right and try the next code.");
        }
        user.setMfaEnabled(true);
        userRepository.save(user);
        audit.recordFor(user, AuditAction.MFA_ENABLED, true, null, null);
        return replaceBackupCodes(user);
    }

    /** New backup codes; the old ones stop working. Needs a code from the app, not a backup code. */
    @Transactional
    public List<String> regenerateBackupCodes(String username, String code) {
        User user = user(username);
        if (!user.isMfaEnabled()) {
            throw new IllegalStateException("Two-step login is not on.");
        }
        if (!acceptAuthenticatorCode(user, code)) {
            throw new IllegalStateException("Invalid code from the authenticator app.");
        }
        userRepository.save(user);
        List<String> codes = replaceBackupCodes(user);
        audit.recordFor(user, AuditAction.BACKUP_CODES_CREATED, true, null, null);
        return codes;
    }

    /** Turns two-step login off. Accepts a code from the app or a backup code, for when the phone is gone. */
    @Transactional
    public void disableMfa(String username, String code) {
        User user = user(username);
        if (!user.isMfaEnabled() || user.getMfaSecret() == null) {
            throw new IllegalStateException("Two-step login is not on.");
        }
        if (user.isTwoStepRequired() && user.getPasskeyCount() == 0) {
            throw new IllegalStateException("Your administrator requires two-step login. Add a passkey first if you want to turn the authenticator app off.");
        }
        if (checkCode(user, code) == CodeCheck.INVALID) {
            audit.recordFor(user, AuditAction.MFA_DISABLED, false, null, "invalid code");
            throw new IllegalStateException("Invalid code.");
        }
        user.setMfaEnabled(false);
        user.setMfaSecret(null);
        user.setMfaLastStep(null);
        userRepository.save(user);
        backupCodes.deleteByUserId(user.getId());
        audit.recordFor(user, AuditAction.MFA_DISABLED, true, null, null);
    }

    /**
     * Checks a login code: first as a code from the app, then as a backup code, which is used up. The caller saves
     * the user, because an accepted app code moves the last used time step.
     */
    @Transactional
    public CodeCheck checkCode(User user, String code) {
        if (code == null || code.isBlank()) {
            return CodeCheck.INVALID;
        }
        String trimmed = code.trim();
        if (acceptAuthenticatorCode(user, trimmed)) {
            return CodeCheck.AUTHENTICATOR;
        }
        String normalized = normalizeBackupCode(trimmed);
        if (normalized.length() != 8) {
            return CodeCheck.INVALID;
        }
        for (MfaBackupCode backup : backupCodes.findByUserIdAndUsedAtIsNull(user.getId())) {
            if (passwordEncoder.matches(normalized, backup.getCodeHash())) {
                backup.setUsedAt(ZonedDateTime.now());
                backupCodes.save(backup);
                return CodeCheck.BACKUP_CODE;
            }
        }
        return CodeCheck.INVALID;
    }

    private boolean acceptAuthenticatorCode(User user, String code) {
        OptionalLong step = totpVerifier.matchingStep(user.getMfaSecret(), code == null ? null : code.trim(), user.getMfaLastStep());
        step.ifPresent(user::setMfaLastStep);
        return step.isPresent();
    }

    private List<String> replaceBackupCodes(User user) {
        backupCodes.deleteByUserId(user.getId());
        List<String> codes = new ArrayList<>();
        for (int i = 0; i < BACKUP_CODE_COUNT; i++) {
            String code = newBackupCode();
            codes.add(code.substring(0, 4) + "-" + code.substring(4));
            backupCodes.save(MfaBackupCode.builder().userId(user.getId()).codeHash(passwordEncoder.encode(code)).build());
        }
        return codes;
    }

    static String newBackupCode() {
        StringBuilder code = new StringBuilder(8);
        for (int i = 0; i < 8; i++) {
            code.append(BACKUP_ALPHABET.charAt(RANDOM.nextInt(BACKUP_ALPHABET.length())));
        }
        return code.toString();
    }

    /** People type codes with spaces, dashes and capitals. */
    static String normalizeBackupCode(String code) {
        return code.replaceAll("[\\s-]", "").toLowerCase(Locale.ROOT);
    }
}
