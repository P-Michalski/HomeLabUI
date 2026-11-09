package com.example.backend.application.dto.integrations.adguard;

public record AdGuardStatusDto(
        boolean protectionEnabled,
        // Milliseconds until protection resumes; 0 while disabled means it stays off until turned back on.
        long protectionDisabledDurationMs,
        String version,
        boolean running
) {
}
