package com.example.backend.application.dto.integrations.adguard;

public record AdGuardUpdateDto(
        String currentVersion,
        String newVersion,
        boolean updateAvailable,
        boolean canAutoUpdate,
        // True when AdGuard itself has update checks off, as the official Docker image does.
        boolean updateCheckDisabled
) {
}
