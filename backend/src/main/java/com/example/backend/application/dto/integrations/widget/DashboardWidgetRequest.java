package com.example.backend.application.dto.integrations.widget;

import com.example.backend.domain.integrations.widget.WidgetType;
import jakarta.validation.constraints.NotNull;

import java.util.Map;
import java.util.UUID;

/** integrationId may only be left out for a widget that needs no integration (see WidgetType#isStandalone). */
public record DashboardWidgetRequest(
        UUID integrationId,
        UUID dashboardId,
        @NotNull WidgetType type,
        int positionX,
        int positionY,
        int width,
        int height,
        Map<String, Object> settings
) {
}
