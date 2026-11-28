package com.example.backend.api.utils;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseCookie;
import org.springframework.stereotype.Component;

@Component
public class CookieService {
    @Value("${security.cookie.refresh-token.max-age}")
    private long cookieMaxAge;

    @Value("${security.cookie.refresh-token.secure}")
    private boolean isCookieSecure;

    public ResponseCookie createRefreshTokenCookie(String refreshToken) {
        return ResponseCookie.from("refresh_token", refreshToken)
                .httpOnly(true)
                .secure(isCookieSecure)
                .path("/api/auth")
                .maxAge(cookieMaxAge)
                .sameSite("Strict")
                .build();
    }

    /** Name of the cookie that carries an invitation through a GitHub or Google sign-in. */
    public static final String INVITATION_COOKIE = "hl_invitation";

    /**
     * Holds the invitation token while the browser goes to GitHub or Google and back. Lax, because the way back is
     * a top-level redirect from the provider; ten minutes is enough for a sign-in.
     */
    public ResponseCookie createInvitationCookie(String token) {
        return ResponseCookie.from(INVITATION_COOKIE, token)
                .httpOnly(true)
                .secure(isCookieSecure)
                .path("/")
                .maxAge(600)
                .sameSite("Lax")
                .build();
    }

    public ResponseCookie deleteInvitationCookie() {
        return ResponseCookie.from(INVITATION_COOKIE, "")
                .httpOnly(true)
                .secure(isCookieSecure)
                .path("/")
                .maxAge(0)
                .sameSite("Lax")
                .build();
    }

    public ResponseCookie deleteRefreshTokenCookie() {
        return ResponseCookie.from("refresh_token", "")
                .httpOnly(true)
                .secure(isCookieSecure)
                .path("/api/auth")
                .maxAge(0)
                .sameSite("Strict")
                .build();
    }
}
