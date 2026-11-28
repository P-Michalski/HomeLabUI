package com.example.backend.application.dto.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Finishes a GitHub or Google sign-in: the one-time code from the redirect, and the two-step code if the account has one. */
public record OAuthExchangeRequest(@NotBlank @Size(max = 100) String code, @Size(max = 20) String mfaCode) {
}
