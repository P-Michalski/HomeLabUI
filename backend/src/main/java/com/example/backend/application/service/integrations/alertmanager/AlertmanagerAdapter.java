package com.example.backend.application.service.integrations.alertmanager;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class AlertmanagerAdapter implements IntegrationAdapter {
    private final AlertmanagerService alertmanagerService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.ALERTMANAGER;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case ALERTMANAGER_OVERVIEW -> alertmanagerService.getOverview(integration);
            case ALERTMANAGER_ALERTS, ALERTMANAGER_SUPPRESSED -> alertmanagerService.getAlerts(integration);
            case ALERTMANAGER_SILENCES -> alertmanagerService.getSilences(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        alertmanagerService.testConnection(integration);
    }
}
