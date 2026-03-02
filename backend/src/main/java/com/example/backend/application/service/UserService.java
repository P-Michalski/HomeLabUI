package com.example.backend.application.service;

import com.example.backend.application.dto.user.AdminUserUpdateRequest;
import com.example.backend.application.dto.user.password.ChangePasswordRequest;
import com.example.backend.application.dto.user.UserProfileUpdateRequest;
import com.example.backend.application.dto.user.UserResponse;
import com.example.backend.domain.auth.RefreshTokenRepository;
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

    @Transactional
    public User createUser(String email, String username, String password, AuthProvider provider) {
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
                .role(Role.USER)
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

        user.setFirstName(request.getFirstName());
        user.setLastName(request.getLastName());
        user.setAvatarUrl(request.getAvatarUrl());
        user.setDescription(request.getDescription());
        user.setLocale(request.getLocale());

        return UserResponse.fromEntity(userRepository.save(user));
    }

    @Transactional
    public UserResponse updateUserAsAdmin(UUID userId, AdminUserUpdateRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalStateException("User not found"));

        user.setFirstName(request.getFirstName());
        user.setLastName(request.getLastName());
        user.setAvatarUrl(request.getAvatarUrl());
        user.setDescription(request.getDescription());
        user.setLocale(request.getLocale());

        user.setEnabled(request.isEnabled());
        user.setLocked(request.isLocked());
        user.setRole(request.getRole());

        if (!user.isEnabled() || user.isLocked()) {
            refreshTokenRepository.deleteByUser(user);
        }

        return UserResponse.fromEntity(userRepository.save(user));
    }

    @Transactional
    public void changePassword(String username, ChangePasswordRequest request) {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new IllegalStateException("User not found"));

        if (user.getProvider() != AuthProvider.LOCAL) {
            throw new IllegalStateException("Cannot change password to " + user.getProvider() + " connected user.");
        }

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
            throw new IllegalStateException("Current password is incorrect.");
        }

        if (passwordEncoder.matches(request.getNewPassword(), user.getPassword())) {
            throw new IllegalStateException("New password cannot be the same as the current password.");
        }

        user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);

        refreshTokenRepository.deleteByUser(user);
    }

    @Transactional
    public String generatePasswordResetToken(UUID userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalStateException("User not found"));

        if (user.getProvider() != AuthProvider.LOCAL) {
            throw new IllegalStateException("Cannot generate password reset token for " + user.getProvider() + " connected user.");
        }

        return createAndSendPasswordResetLink(user);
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
    }

    @Transactional
    public void requestPasswordResetByUser(String email) {
        Optional<User> userOpt = userRepository.findByEmail(email);
        if (userOpt.isEmpty()) return;

        User user = userOpt.get();

        if (user.getProvider() != AuthProvider.LOCAL) return;

        createAndSendPasswordResetLink(user);
    }
}
