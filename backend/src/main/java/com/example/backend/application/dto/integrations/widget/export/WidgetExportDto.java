package com.example.backend.application.dto.integrations.widget.export;

import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.WidgetType;

import java.util.Map;

public record WidgetExportDto(
        IntegrationType requiredIntegration,
        WidgetType type,
        int x,
        int y,
        int width,
        int height,
        Map<String, Object> settings
) {
}
