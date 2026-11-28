package com.example.backend.application.service.integrations.grafana;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class GrafanaAdapter implements IntegrationAdapter {
    private final GrafanaService grafanaService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.GRAFANA;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case GRAFANA_OVERVIEW -> grafanaService.getOverview(integration);
            case GRAFANA_ALERTS -> grafanaService.getAlerts(integration);
            case GRAFANA_DATASOURCES -> grafanaService.getDatasources(integration);
            case GRAFANA_DASHBOARDS -> grafanaService.getDashboards(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Grafana widgets have no actions.");
    }

    @Override
    public void testConnection(Integration integration) {
        grafanaService.testConnection(integration);
    }
}
