package com.example.backend.application.dto.auth;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class AuthResponse {
    private String token; // JWT access token
    private String refreshToken;

    @Builder.Default
    private boolean mfaRequired = false;
}
