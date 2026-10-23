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
