package com.example.backend.application.service;

import com.example.backend.application.dto.auth.AuthResponse;
import com.example.backend.application.dto.user.InitialCredentialsRequest;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.auth.RefreshTokenRepository;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.config.init.DefaultAdmin;
import com.example.backend.infrastructure.security.service.CurrentSession;
import com.example.backend.infrastructure.security.service.JwtTokenService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/**
 * Replaces the well-known first-start credentials of the built-in administrator with the user's own. All three must
 * change: a login, e-mail or password from the documentation would be the first thing anyone tries.
 */
@Service
@RequiredArgsConstructor
public class InitialCredentialsService {
    private final UserRepository users;
    private final RefreshTokenRepository sessions;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenService jwt;
    private final AuditService audit;

    /**
     * Saves the new credentials and answers a new access token for the current session, because the token names
     * the login, which just changed. Other sessions are ended.
     */
    @Transactional
    public AuthResponse replace(String currentUsername, InitialCredentialsRequest request) {
        User user = users.findByUsername(currentUsername).orElseThrow(() -> new IllegalStateException("User not found"));
        if (!user.isCredentialsChangeRequired()) {
            throw new IllegalStateException("This account already has its own credentials.");
        }
        String username = request.username().trim();
        String email = request.email().trim().toLowerCase();
        if (username.equalsIgnoreCase(DefaultAdmin.USERNAME)) {
            throw new IllegalStateException("Choose a login other than the default one.");
        }
        if (email.equalsIgnoreCase(DefaultAdmin.EMAIL)) {
            throw new IllegalStateException("Enter your own e-mail address.");
        }
        if (request.password().equals(DefaultAdmin.PASSWORD) || passwordEncoder.matches(request.password(), user.getPassword())) {
            throw new IllegalStateException("Choose a password other than the default one.");
        }
        users.findByUsername(username).filter(other -> !other.getId().equals(user.getId())).ifPresent(other -> {
            throw new IllegalStateException("Username is already in use");
        });
        users.findByEmail(email).filter(other -> !other.getId().equals(user.getId())).ifPresent(other -> {
            throw new IllegalStateException("Email is already in use");
        });

        user.setUsername(username);
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(request.password()));
        user.setCredentialsChangeRequired(false);
        users.save(user);

        UUID session = CurrentSession.id();
        if (session == null) throw new IllegalStateException("Sign in again to continue.");
        sessions.deleteOtherSessions(user.getId(), session);
        audit.recordFor(user, AuditAction.INITIAL_CREDENTIALS_REPLACED, true, null, "login " + username);
        return AuthResponse.builder().token(jwt.generateToken(user, session)).mfaRequired(false).build();
    }
}
