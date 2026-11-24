package com.example.backend.application.dto.integrations;

import com.example.backend.domain.integrations.integration.IntegrationAuthType;
import com.example.backend.domain.integrations.integration.IntegrationType;

import java.util.UUID;

public record IntegrationResponse(
        UUID id,
        String name,
        IntegrationType type,
        String url,
        IntegrationAuthType authType,
        boolean isActive,
        /** The plugin an integration of type PLUGIN was added from; null otherwise. */
        String plugin
) {
}
