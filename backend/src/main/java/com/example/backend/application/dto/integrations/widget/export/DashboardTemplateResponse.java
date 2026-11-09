package com.example.backend.application.dto.integrations.widget.export;

import com.example.backend.domain.integrations.integration.IntegrationType;

import java.util.List;

public record DashboardTemplateResponse(
        String id,
        String name,
        String description,
        String icon,
        int widgetCount,
        List<IntegrationType> requiredIntegrations,
        List<IntegrationType> missingIntegrations
) {
}
