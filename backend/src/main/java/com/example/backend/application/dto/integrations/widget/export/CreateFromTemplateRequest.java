package com.example.backend.application.dto.integrations.widget.export;

import com.example.backend.domain.integrations.integration.IntegrationType;
import jakarta.validation.constraints.NotBlank;

import java.util.Map;
import java.util.UUID;

/**
 * @param integrations which integration to use for a type when the user has several of it
 */
public record CreateFromTemplateRequest(
        @NotBlank String templateId,
        Map<IntegrationType, UUID> integrations
) {
}
