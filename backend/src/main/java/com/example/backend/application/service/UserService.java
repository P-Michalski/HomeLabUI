package com.example.backend.application.service;

import com.example.backend.application.dto.user.AdminUserUpdateRequest;
import com.example.backend.application.dto.user.password.ChangePasswordRequest;
import com.example.backend.application.dto.user.UserProfileUpdateRequest;
import com.example.backend.application.dto.user.UserResponse;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.auth.RefreshTokenRepository;
import com.example.backend.infrastructure.security.service.CurrentSession;
import com.example.backend.domain.tokens.PasswordResetToken;
import com.example.backend.domain.tokens.PasswordResetTokenRepository;
import com.example.backend.domain.user.AuthProvider;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class UserService {
    @Value("${app.frontend-url:http://localhost:4200}")
    private String frontendUrl;

    @Value("${security.password-reset-token.expiration-minutes:30}")
    private int expirationMinutes;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final RefreshTokenRepository refreshTokenRepository;
    private final PasswordResetTokenRepository passwordResetTokenRepository;
    private final EmailService emailService;
    private final AuditService audit;
    private final com.example.backend.domain.user.PasskeyRepository passkeys;
    private final com.example.backend.domain.user.MfaBackupCodeRepository backupCodes;
    private final com.example.backend.domain.user.UserAvatarRepository avatars;

    @Transactional
    public User createUser(String email, String username, String password, AuthProvider provider) {
        return createUser(email, username, password, provider, Role.USER);
    }

    @Transactional
    public User createUser(String email, String username, String password, AuthProvider provider, Role role) {
        if (userRepository.existsByEmail(email)) {
            throw new IllegalStateException("Email is already in use");
        }
        if (userRepository.existsByUsername(username)) {
            throw new IllegalStateException("Username is already in use");
        }
        User user = User.builder()
                .email(email)
                .username(username)
                .password(password != null ? passwordEncoder.encode(password) : null)
                .role(role)
                .provider(provider)
                .enabled(true)
                .locked(false)
                .build();

        return userRepository.save(user);
    }

    private String createAndSendPasswordResetLink(User user) {
        passwordResetTokenRepository.deleteByUser(user);

        String token = UUID.randomUUID().toString();
        PasswordResetToken resetToken = PasswordResetToken.builder()
                .token(token)
                .user(user)
                .expiryDate(ZonedDateTime.now().plusMinutes(expirationMinutes))
                .build();

        passwordResetTokenRepository.save(resetToken);

        String resetLink = frontendUrl + "/reset-password?token=" + token;
        emailService.sendPasswordResetEmail(user.getEmail(), resetLink);

        return resetLink;
    }

    public UserResponse getCurrentUser(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("User not found"));
        return UserResponse.fromEntity(user);
    }

    public List<UserResponse> getAllUsers() {
        return userRepository.findAll()
                .stream()
                .map(UserResponse::fromEntity)
                .toList();
    }

    @Transactional
    public UserResponse updateCurrentUser(String username, UserProfileUpdateRequest request) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("User not found"));

        applyProfile(user, request.getFirstName(), request.getLastName(), request.getAvatarUrl(),
                request.getDescription(), request.getLocale());
        forgetUnusedUpload(user);

        return UserResponse.fromEntity(userRepository.save(user));
    }

    /** Copies the profile fields that were sent; a null field keeps its value, an empty string clears it. */
    private static void applyProfile(User user, String firstName, String lastName, String avatarUrl,
                                     String description, String locale) {
        if (firstName != null) user.setFirstName(firstName);
        if (lastName != null) user.setLastName(lastName);
        if (avatarUrl != null) user.setAvatarUrl(avatarUrl.isBlank() ? null : avatarUrl.trim());
        if (description != null) user.setDescription(description);
        if (locale != null) user.setLocale(locale);
    }

    /** An uploaded picture is kept only while the account shows it. */
    private void forgetUnusedUpload(User user) {
        String url = user.getAvatarUrl();
        if (user.getId() != null && (url == null || !url.startsWith(UserAvatarService.UPLOAD_PREFIX)) && avatars.existsById(user.getId())) {
            avatars.deleteById(user.getId());
        }
    }

    /**
     * Turns off another account's two-step login and removes its passkeys, for someone who lost their phone or
     * security key. If the administrator requires two-step login, the account sets it up again on its next sign-in.
     * Its sessions end, so whoever holds a lost device is signed out too.
     */
    @Transactional
    public UserResponse resetTwoStepLogin(UUID userId, String adminUsername) {
        User user = userRepository.findById(userId).orElseThrow(() -> new IllegalStateException("User not found"));
        if (user.getUsername().equals(adminUsername)) {
            throw new IllegalStateException("Turn off your own two-step login in your security settings.");
        }
        int removed = passkeys.deleteByUserId(user.getId());
        boolean hadApp = user.isMfaEnabled();
        user.setMfaEnabled(false);
        user.setMfaSecret(null);
        user.setMfaLastStep(null);
        backupCodes.deleteByUserId(user.getId());
        refreshTokenRepository.deleteByUser(user);
        userRepository.save(user);
        audit.record(AuditAction.TWO_STEP_RESET, true, user.getUsername(),
                (hadApp ? "authenticator app" : "no authenticator app") + ", " + removed + " passkeys");
        // The loaded user still counts the passkeys it had.
        UserResponse response = UserResponse.fromEntity(user);
        response.setPasskeys(0);
        response.setTwoStepSetupRequired(user.isTwoStepRequired());
        return response;
    }

    @Transactional
    public UserResponse updateUserAsAdmin(UUID userId, AdminUserUpdateRequest request, String adminUsername) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalStateException("User not found"));

        // An administrator must not lock themselves out: no demoting, disabling or locking their own account.
        if (user.getUsername().equals(adminUsername)) {
            if (request.getRole() != null && request.getRole() != user.getRole()) {
                throw new IllegalStateException("You cannot change your own role");
            }
            if (Boolean.FALSE.equals(request.getEnabled()) || Boolean.TRUE.equals(request.getLocked())) {
                throw new IllegalStateException("You cannot disable or lock your own account");
            }
        }

        applyProfile(user, request.getFirstName(), request.getLastName(), request.getAvatarUrl(),
                request.getDescription(), request.getLocale());
        forgetUnusedUpload(user);

        List<String> changes = new java.util.ArrayList<>();
        if (request.getRole() != null && request.getRole() != user.getRole()) changes.add("role " + user.getRole() + " -> " + request.getRole());
        if (request.getEnabled() != null && request.getEnabled() != user.isEnabled()) changes.add(request.getEnabled() ? "enabled" : "disabled");
        if (request.getLocked() != null && request.getLocked() != user.isLocked()) changes.add(request.getLocked() ? "locked" : "unlocked");
        if (request.getTwoStepRequired() != null && request.getTwoStepRequired() != user.isTwoStepRequired()) {
            changes.add(request.getTwoStepRequired() ? "two-step login required" : "two-step login optional");
        }

        if (request.getEnabled() != null) user.setEnabled(request.getEnabled());
        if (request.getLocked() != null) user.setLocked(request.getLocked());
        if (request.getRole() != null) user.setRole(request.getRole());
        if (request.getTwoStepRequired() != null) user.setTwoStepRequired(request.getTwoStepRequired());

        if (!user.isEnabled() || user.isLocked()) {
            refreshTokenRepository.deleteByUser(user);
        }

        UserResponse saved = UserResponse.fromEntity(userRepository.save(user));
        audit.record(AuditAction.USER_UPDATED, true, user.getUsername(), changes.isEmpty() ? "profile" : String.join(", ", changes));
        return saved;
    }

    /** Marks the first-login tour finished (or skipped), so it does not open again on any device. */
    @Transactional
    public UserResponse completeOnboarding(String username) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("User not found"));
        if (user.getOnboardingCompletedAt() == null) {
            user.setOnboardingCompletedAt(ZonedDateTime.now());
            user = userRepository.save(user);
        }
        return UserResponse.fromEntity(user);
    }

    @Transactional
    public void changePassword(String username, ChangePasswordRequest request) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("User not found"));

        if (user.getProvider() != AuthProvider.LOCAL) {
            throw new IllegalStateException("Cannot change password to " + user.getProvider() + " connected user.");
        }

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
            audit.recordFor(user, AuditAction.PASSWORD_CHANGED, false, null, "wrong current password");
            throw new IllegalStateException("Current password is incorrect.");
        }

        if (passwordEncoder.matches(request.getNewPassword(), user.getPassword())) {
            throw new IllegalStateException("New password cannot be the same as the current password.");
        }

        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);

        // Other devices are signed out; the one that changed the password stays signed in.
        int ended = refreshTokenRepository.deleteOtherSessions(user.getId(), currentSessionOrNone());
        audit.recordFor(user, AuditAction.PASSWORD_CHANGED, true, null, ended > 0 ? "signed out " + ended + " other sessions" : null);
    }

    private static UUID currentSessionOrNone() {
        UUID current = CurrentSession.id();
        return current == null ? new UUID(0, 0) : current;
    }

    @Transactional
    public String generatePasswordResetToken(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalStateException("User not found"));

        if (user.getProvider() != AuthProvider.LOCAL) {
            throw new IllegalStateException("Cannot generate password reset token for " + user.getProvider() + " connected user.");
        }

        String link = createAndSendPasswordResetLink(user);
        audit.record(AuditAction.PASSWORD_RESET_LINK_CREATED, true, user.getUsername(), null);
        return link;
    }

    @Transactional
    public void resetPassword(String token, String newPassword) {
        PasswordResetToken resetToken = passwordResetTokenRepository.findByToken(token)
                .orElseThrow(() -> new IllegalStateException("Invalid password reset token."));

        if (resetToken.getExpiryDate().isBefore(ZonedDateTime.now())) {
            passwordResetTokenRepository.delete(resetToken);
            throw new IllegalStateException("Password reset token has expired.");
        }

        User user = resetToken.getUser();
        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);

        passwordResetTokenRepository.delete(resetToken);
        refreshTokenRepository.deleteByUser(user);
        audit.recordFor(user, AuditAction.PASSWORD_RESET, true, null, null);
    }

    @Transactional
    public void requestPasswordResetByUser(String email) {
        // Without a mail server the link could not reach anyone; an administrator makes one on the Users page.
        if (!emailService.available()) {
            throw new IllegalStateException("Password reset by e-mail is not available. Ask an administrator for a link.");
        }
        Optional<User> userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) return;

        User user = userOpt.get();

        if (user.getProvider() != AuthProvider.LOCAL) return;

        createAndSendPasswordResetLink(user);
    }
}
