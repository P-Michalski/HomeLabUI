package com.example.backend.application.dto.auth;

import com.fasterxml.jackson.annotation.JsonIgnore;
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

    @JsonIgnore
    private String refreshToken;

    @Builder.Default
    private boolean mfaRequired = false;
}
