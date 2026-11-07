package com.example.backend.application.dto.integrations;

import com.example.backend.domain.integrations.integration.IntegrationAuthType;
import com.example.backend.domain.integrations.integration.IntegrationType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.Map;

public record IntegrationRequest(
        @NotBlank String name,
        @NotNull IntegrationType type,
        @NotBlank String url,
        @NotNull IntegrationAuthType authType,

        // Zależnie od typu uwierzytelniania, walidacja na poziomie warstwy serwisowej
        // będzie sprawdzać, czy mapa zawiera wymagane klucze (np. 'username', 'token').
        Map<String, String> authCredentials,
        Map<String, Object> settings,
        boolean isActive
) {
}
