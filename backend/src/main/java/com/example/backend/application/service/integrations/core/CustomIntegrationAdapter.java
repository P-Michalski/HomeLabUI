package com.example.backend.application.service.integrations.core;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

/** Custom widget data and actions go straight through CustomProxyService, so only the connection test lives here. */
@Component
@RequiredArgsConstructor
public class CustomIntegrationAdapter implements IntegrationAdapter {
    private final CustomProxyService customProxyService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.CUSTOM;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        throw new UnsupportedOperationException("Custom integrations only support custom widgets");
    }

    @Override
    public void executeAction(
            DashboardWidget widget,
            Integration integration,
            String action,
            Map<String, Object> params) {
        throw new UnsupportedOperationException("Custom integrations only support custom widgets");
    }

    @Override
    public void testConnection(Integration integration) {
        customProxyService.testConnection(integration);
    }
}
