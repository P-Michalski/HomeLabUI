package com.example.backend.application.dto.integrations.adguard;

public record AdGuardUpdateDto(
        String currentVersion,
        String newVersion,
        boolean updateAvailable,
        boolean canAutoUpdate
) {
}
