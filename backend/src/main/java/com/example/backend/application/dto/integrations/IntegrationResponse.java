package com.example.backend.application.dto.integrations;

import com.example.backend.domain.integrations.integration.IntegrationType;

import java.util.UUID;

public record IntegrationResponse(
        UUID id,
        String name,
        IntegrationType type,
        String url,
        String username,
        boolean isActive
) {
}
