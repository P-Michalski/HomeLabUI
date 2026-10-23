package com.example.backend.application.service.integrations.core;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;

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
}
