package com.example.backend.api.controller;

import com.example.backend.api.utils.CookieService;
import com.example.backend.application.dto.auth.*;
import com.example.backend.application.dto.user.admin.AdminUserDtos.InvitationInfo;
import com.example.backend.application.service.AuthService;
import com.example.backend.application.service.InvitationService;
import com.example.backend.application.service.PasskeyService;
import com.example.backend.application.service.UserService;
import com.example.backend.infrastructure.security.oauth2.OAuthProviders;
import com.example.backend.infrastructure.security.service.ClientInfoProvider;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {
    private final AuthService authService;
    private final ClientInfoProvider clientInfo;
    private final UserService userService;
    private final CookieService cookieService;
    private final InvitationService invitations;
    private final PasskeyService passkeyService;
    private final OAuthProviders oauthProviders;

    private ResponseEntity<AuthResponse> buildResponseWithCookie(AuthResponse response) {
        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookieService.createRefreshTokenCookie(response.getRefreshToken()).toString())
                .body(response);
    }

    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request, HttpServletRequest http) {
        AuthResponse response = authService.register(request, clientInfo.of(http));
        return buildResponseWithCookie(response);
    }

    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        AuthResponse response = authService.login(request, clientInfo.of(http));

        if (response.isMfaRequired()) {
            return ResponseEntity.ok(response);
        }

        return buildResponseWithCookie(response);
    }

    /** A challenge for signing in with a passkey. */
    @PostMapping("/passkey/options")
    public PasskeyDtos.LoginOptions passkeyOptions() {
        return passkeyService.loginOptions();
    }

    /** Signs in with the passkey the browser returned for that challenge. */
    @PostMapping("/passkey/login")
    public ResponseEntity<AuthResponse> passkeyLogin(@Valid @RequestBody PasskeyDtos.LoginRequest request, HttpServletRequest http) {
        return buildResponseWithCookie(authService.loginWithPasskey(request.challengeId(), request.credential(), clientInfo.of(http)));
    }

    /** Finishes a GitHub or Google sign-in with the one-time code from the redirect. */
    @PostMapping("/oauth2/exchange")
    public ResponseEntity<AuthResponse> exchangeOAuthCode(@Valid @RequestBody OAuthExchangeRequest request, HttpServletRequest http) {
        AuthResponse response = authService.exchangeOAuthCode(request.code(), request.mfaCode(), clientInfo.of(http));
        return response.isMfaRequired() ? ResponseEntity.ok(response) : buildResponseWithCookie(response);
    }

    /** The providers the sign-in page offers, such as "github" and "google"; empty when none is set up. */
    @GetMapping("/providers")
    public List<String> providers() {
        return oauthProviders.names();
    }

    /** What the sign-up page shows about an invitation link; 400 when the link does not work. */
    @GetMapping("/invitations/{token}")
    public InvitationInfo invitation(@PathVariable String token) {
        return invitations.describe(token);
    }

    /**
     * Starts a GitHub or Google sign-up from an invitation: the token goes into a short-lived cookie, which the
     * sign-in's success handler reads when the provider sends the browser back.
     */
    @PostMapping("/invitations/{token}/oauth")
    public ResponseEntity<Void> startOAuthSignUp(@PathVariable String token) {
        invitations.describe(token);
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, cookieService.createInvitationCookie(token).toString())
                .build();
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@CookieValue(name = "refresh_token", required = false) String refreshToken) {
        if (refreshToken != null && !refreshToken.isEmpty()) {
            authService.logout(refreshToken);
        }

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, cookieService.deleteRefreshTokenCookie().toString())
                .build();
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthResponse> refreshToken(@CookieValue(name = "refresh_token") String refreshToken, HttpServletRequest http) {
        AuthResponse response = authService.refreshToken(refreshToken, clientInfo.of(http));
        return buildResponseWithCookie(response);
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        userService.resetPassword(request.getToken(), request.getNewPassword());
        return ResponseEntity.ok().build();
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<ApiResponse> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        userService.requestPasswordResetByUser(request.getEmail());

        ApiResponse response = ApiResponse.builder()
                .message("Password reset link has been sent to your email.")
                .build();

        return ResponseEntity.ok(response);
    }
}
