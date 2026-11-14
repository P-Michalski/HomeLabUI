package com.example.backend.api.controller;

import com.example.backend.api.utils.CookieService;
import com.example.backend.application.dto.auth.*;
import com.example.backend.application.service.AuthService;
import com.example.backend.application.service.UserService;
import com.example.backend.infrastructure.security.service.ClientInfoProvider;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {
    private final AuthService authService;
    private final ClientInfoProvider clientInfo;
    private final UserService userService;
    private final CookieService cookieService;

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

    /** Finishes a GitHub or Google sign-in with the one-time code from the redirect. */
    @PostMapping("/oauth2/exchange")
    public ResponseEntity<AuthResponse> exchangeOAuthCode(@Valid @RequestBody OAuthExchangeRequest request, HttpServletRequest http) {
        AuthResponse response = authService.exchangeOAuthCode(request.code(), request.mfaCode(), clientInfo.of(http));
        return response.isMfaRequired() ? ResponseEntity.ok(response) : buildResponseWithCookie(response);
    }

    /** What the login page needs to know before anyone signs in. */
    @GetMapping("/config")
    public java.util.Map<String, Object> config() {
        return java.util.Map.of("registrationEnabled", authService.registrationEnabled());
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
