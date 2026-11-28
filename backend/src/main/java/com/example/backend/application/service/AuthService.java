package com.example.backend.application.service;

import com.example.backend.application.dto.auth.AuthResponse;
import com.example.backend.application.dto.auth.LoginRequest;
import com.example.backend.application.dto.auth.RegisterRequest;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.audit.ClientInfo;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.auth.RefreshToken;
import com.example.backend.domain.user.AuthProvider;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.security.service.JwtTokenService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZonedDateTime;

@Service
@RequiredArgsConstructor
@Transactional
public class AuthService {
    private final UserService userService;
    private final UserRepository userRepository;
    private final JwtTokenService jwtTokenService;
    private final AuthenticationManager authenticationManager;
    private final RefreshTokenService refreshTokenService;
    private final MfaService mfaService;
    private final AuditService audit;
    private final OAuthLoginCodes oauthCodes;
    private final InvitationService invitations;
    private final PasskeyService passkeys;

    /**
     * Makes an account from an invitation, with the role the administrator gave it. Nobody can sign up without
     * one; if anything fails, the transaction rolls back and the invitation stays unused.
     */
    public AuthResponse register(RegisterRequest request, ClientInfo client) {
        var invitation = invitations.usable(request.getInvitationToken())
                .orElseThrow(() -> new IllegalStateException(InvitationService.NOT_VALID));
        if (!InvitationService.matchesEmail(invitation, request.getEmail())) {
            throw new IllegalStateException("This invitation is for another e-mail address.");
        }
        User user = userService.createUser(
                request.getEmail().trim(),
                request.getUsername().trim(),
                request.getPassword(),
                AuthProvider.LOCAL,
                invitation.getRole()
        );
        invitations.redeem(request.getInvitationToken(), user);
        user.setLastLogin(ZonedDateTime.now());
        audit.recordForNewAccount(user, AuditAction.ACCOUNT_CREATED, "invitation, role " + invitation.getRole());
        return signIn(user, client);
    }

    public AuthResponse login(LoginRequest request, ClientInfo client) {
        User user = userRepository.findByEmailOrUsername(request.getLogin(), request.getLogin()).orElse(null);
        if (user == null || (user.getProvider() != AuthProvider.LOCAL && user.getPassword() == null)) {
            audit.recordFor(user == null ? null : user.getId(), request.getLogin(), AuditAction.LOGIN_FAILED, false, null,
                    user == null ? "unknown account" : "account signs in with " + user.getProvider());
            throw new BadCredentialsException("Invalid login or password.");
        }

        try {
            authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(request.getLogin(), request.getPassword()));
        } catch (AuthenticationException e) {
            audit.recordFor(user, AuditAction.LOGIN_FAILED, false, null, reasonOf(e));
            throw e;
        }

        AuditAction action = AuditAction.LOGIN;
        if (user.isMfaEnabled()) {
            if (request.getMfaCode() == null || request.getMfaCode().trim().isEmpty()) {
                return AuthResponse.builder().mfaRequired(true).build();
            }
            MfaService.CodeCheck check = mfaService.checkCode(user, request.getMfaCode());
            if (check == MfaService.CodeCheck.INVALID) {
                audit.recordFor(user, AuditAction.LOGIN_MFA_FAILED, false, null, null);
                throw new BadCredentialsException("Invalid two-step login code.");
            }
            if (check == MfaService.CodeCheck.BACKUP_CODE) {
                action = AuditAction.LOGIN_BACKUP_CODE;
            }
        }

        user.setLastLogin(ZonedDateTime.now());
        userRepository.save(user);
        audit.recordFor(user, action, true, null, null);
        return signIn(user, client);
    }

    /**
     * Signs in with a passkey. The passkey stands for both the password and the second step: the authenticator
     * checked the user (PIN, fingerprint or face) before it signed.
     */
    public AuthResponse loginWithPasskey(String challengeId, java.util.Map<String, Object> credential, ClientInfo client) {
        User user = passkeys.authenticate(challengeId, credential);
        if (!user.isEnabled() || user.isLocked()) {
            audit.recordFor(user, AuditAction.LOGIN_FAILED, false, null, user.isLocked() ? "account locked" : "account disabled");
            throw user.isLocked() ? new LockedException("Account has been locked") : new DisabledException("Account is disabled");
        }
        user.setLastLogin(ZonedDateTime.now());
        userRepository.save(user);
        audit.recordFor(user, AuditAction.LOGIN_PASSKEY, true, null, null);
        return signIn(user, client);
    }

    private static String reasonOf(AuthenticationException e) {
        if (e instanceof LockedException) return "account locked";
        if (e instanceof DisabledException) return "account disabled";
        return "wrong password";
    }

    /** Opens a session: an access token tied to it, and the refresh token for the cookie. */
    public AuthResponse signIn(User user, ClientInfo client) {
        RefreshTokenService.IssuedSession session = refreshTokenService.createSession(user.getId(), client);
        return AuthResponse.builder()
                .token(jwtTokenService.generateToken(user, session.session().getId()))
                .refreshToken(session.token())
                .mfaRequired(false)
                .build();
    }

    /** Swaps a refresh token for a new one in the same session, with a new access token. */
    public AuthResponse refreshToken(String token, ClientInfo client) {
        RefreshTokenService.IssuedSession session = refreshTokenService.rotate(token, client);
        RefreshToken refreshed = session.session();
        User user = refreshed.getUser();
        // Throwing rolls the rotation back; disabling or locking an account already ends its sessions.
        if (!user.isEnabled()) {
            throw new DisabledException("Account is disabled");
        }
        if (user.isLocked()) {
            throw new LockedException("Account has been locked");
        }
        return AuthResponse.builder()
                .token(jwtTokenService.generateToken(user, refreshed.getId()))
                .refreshToken(session.token())
                .build();
    }

    /**
     * Second half of a GitHub or Google sign-in. Accounts with two-step login need its code here too, which the
     * provider's sign-in skipped before. The one-time code is used up only when the sign-in succeeds.
     */
    public AuthResponse exchangeOAuthCode(String code, String mfaCode, ClientInfo client) {
        java.util.UUID userId = oauthCodes.peek(code)
                .orElseThrow(() -> new BadCredentialsException("This sign-in has expired. Sign in again."));
        User user = userRepository.findById(userId).orElseThrow(() -> new BadCredentialsException("This sign-in has expired. Sign in again."));
        if (!user.isEnabled()) throw new DisabledException("Account is disabled");
        if (user.isLocked()) throw new LockedException("Account has been locked");
        AuditAction action = AuditAction.OAUTH_LOGIN;
        if (user.isMfaEnabled()) {
            if (mfaCode == null || mfaCode.isBlank()) {
                return AuthResponse.builder().mfaRequired(true).build();
            }
            MfaService.CodeCheck check = mfaService.checkCode(user, mfaCode);
            if (check == MfaService.CodeCheck.INVALID) {
                oauthCodes.failedTry(code);
                audit.recordFor(user, AuditAction.LOGIN_MFA_FAILED, false, null, String.valueOf(user.getProvider()));
                throw new BadCredentialsException("Invalid two-step login code.");
            }
            if (check == MfaService.CodeCheck.BACKUP_CODE) action = AuditAction.LOGIN_BACKUP_CODE;
        }
        if (!oauthCodes.consume(code)) {
            throw new BadCredentialsException("This sign-in has expired. Sign in again.");
        }
        user.setLastLogin(ZonedDateTime.now());
        userRepository.save(user);
        audit.recordFor(user, action, true, null, String.valueOf(user.getProvider()));
        return signIn(user, client);
    }

    public void logout(String token) {
        refreshTokenService.findByToken(token).ifPresent(session -> {
            audit.recordFor(session.getUser(), AuditAction.LOGOUT, true, null, null);
            refreshTokenService.endSession(session.getUser().getId(), session.getId());
        });
    }
}
