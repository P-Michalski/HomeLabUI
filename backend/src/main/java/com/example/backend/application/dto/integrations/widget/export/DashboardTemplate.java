package com.example.backend.application.dto.integrations.widget.export;

import com.example.backend.domain.integrations.integration.IntegrationType;

import java.util.List;

/** A ready-made dashboard, as stored in {@code resources/dashboard-templates}. */
public record DashboardTemplate(
        String id,
        String name,
        String description,
        String icon,
        List<WidgetExportDto> widgets
) {
    public List<IntegrationType> requiredIntegrations() {
        return widgets.stream().map(WidgetExportDto::requiredIntegration).filter(java.util.Objects::nonNull).distinct().toList();
    }
}
