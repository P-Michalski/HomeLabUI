package com.example.backend.application.dto.integrations.adguard;

public record TopClientDto(
        String ip,
        String name,
        int queriesCount
) {
}
