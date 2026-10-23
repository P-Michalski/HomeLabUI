package com.example.backend.application.dto.integrations.widget;

import com.example.backend.domain.integrations.widget.WidgetType;

import java.util.Map;
import java.util.UUID;

public record DashboardWidgetResponse(
        UUID id,
        UUID integrationId,
        WidgetType type,
        int positionX,
        int positionY,
        int width,
        int height,
        Map<String, Object> settings
) {
}
