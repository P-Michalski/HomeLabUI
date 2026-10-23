package com.example.backend.application.dto.integrations.adguard;

public record AdGuardStatusDto(
        boolean protectionEnabled,
        String version,
        boolean running
) {
    
}
