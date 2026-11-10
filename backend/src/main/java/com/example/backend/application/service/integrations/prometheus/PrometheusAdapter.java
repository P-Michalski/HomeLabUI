package com.example.backend.application.service.integrations.prometheus;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class PrometheusAdapter implements IntegrationAdapter {
    private final PrometheusService prometheusService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.PROMETHEUS;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case PROMETHEUS_OVERVIEW -> prometheusService.getOverview(integration);
            case PROMETHEUS_TARGETS, PROMETHEUS_DOWN_TARGETS -> prometheusService.getTargets(integration);
            case PROMETHEUS_ALERTS -> prometheusService.getAlerts(integration);
            case PROMETHEUS_RULES -> prometheusService.getRules(integration);
            case PROMETHEUS_TOP_METRICS -> prometheusService.getTopMetrics(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        prometheusService.testConnection(integration);
    }
}
