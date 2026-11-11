package com.example.backend.application.service.integrations.core;

import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;

import java.util.List;
import java.util.Map;

public interface IntegrationAdapter {
    IntegrationType getSupportedType();

    Object getWidgetData(DashboardWidget widget, Integration integration);

    void executeAction(
            DashboardWidget widget,
            Integration integration,
            String action,
            Map<String, Object> params
    );

    void testConnection(Integration integration);

    /** Choices for widgets that show one specific item. Most widgets have none. */
    default List<WidgetOptionDto> getWidgetOptions(DashboardWidget widget, Integration integration) {
        return List.of();
    }

    /** Numbers to record every few minutes for the history widgets. Most integrations record none. */
    default Map<String, Double> collectMetrics(Integration integration) {
        return Map.of();
    }
}
