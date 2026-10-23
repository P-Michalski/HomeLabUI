package com.example.backend.application.dto.integrations;

import com.example.backend.domain.integrations.integration.IntegrationType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.Map;

public record IntegrationRequest(
        @NotBlank String name,
        @NotNull IntegrationType type,
        @NotBlank String url,
        String username,
        String apiKey,
        Map<String, Object> settings,
        boolean isActive
) {
}
