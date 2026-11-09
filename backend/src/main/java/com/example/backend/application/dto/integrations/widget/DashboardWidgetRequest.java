package com.example.backend.application.dto.integrations.widget;

import com.example.backend.domain.integrations.widget.WidgetType;
import jakarta.validation.constraints.NotNull;

import java.util.Map;
import java.util.UUID;

public record DashboardWidgetRequest(
        @NotNull UUID integrationId,
        UUID dashboardId,
        @NotNull WidgetType type,
        int positionX,
        int positionY,
        int width,
        int height,
        Map<String, Object> settings
) {
}
