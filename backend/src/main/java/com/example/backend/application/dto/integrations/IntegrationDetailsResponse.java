package com.example.backend.application.dto.integrations;

import com.example.backend.domain.integrations.integration.IntegrationAuthType;
import com.example.backend.domain.integrations.integration.IntegrationType;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Integration data for the edit form. Secrets are never included, only whether one is stored. */
public record IntegrationDetailsResponse(
        UUID id,
        String name,
        IntegrationType type,
        String url,
        IntegrationAuthType authType,
        boolean isActive,
        Map<String, String> visibleCredentials,
        boolean hasStoredSecret,
        boolean ignoreTls,
        List<String> additionalUrls
) {
}
