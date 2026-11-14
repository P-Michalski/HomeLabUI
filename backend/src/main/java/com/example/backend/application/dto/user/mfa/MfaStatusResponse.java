package com.example.backend.application.dto.user.mfa;

/** Whether two-step login is on, and how many backup codes are still unused. */
public record MfaStatusResponse(boolean enabled, long backupCodesLeft) {
}
