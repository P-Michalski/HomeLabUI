package com.example.backend.application.service.integrations.portainer;

import com.example.backend.application.service.map.Topology;
import com.example.backend.application.dto.integrations.metrics.MetricHistory.Metric;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.integrations.core.MetricHistoryService;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class PortainerAdapter implements IntegrationAdapter {
    private static final List<Metric> HISTORY = List.of(new Metric("running", "Running"), new Metric("stopped", "Stopped"));

    private final PortainerService portainerService;
    private final MetricHistoryService metricHistoryService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.PORTAINER;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case PORTAINER_HISTORY -> metricHistoryService.getHistory(integration.getId(), MetricHistoryService.period(widget), HISTORY);
            case PORTAINER_OVERVIEW -> portainerService.getOverview(integration);
            case PORTAINER_ENVIRONMENTS -> portainerService.getEnvironments(integration);
            case PORTAINER_STACKS -> portainerService.getStacks(integration);
            case PORTAINER_CONTAINERS, PORTAINER_STOPPED_CONTAINERS -> portainerService.getContainers(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        long endpointId = params != null && params.get("endpointId") instanceof Number number ? number.longValue() : -1;
        portainerService.controlContainer(integration, action, endpointId, params == null ? null : String.valueOf(params.get("containerId")));
    }

    @Override
    public Map<String, Double> collectMetrics(Integration integration) {
        return portainerService.collectMetrics(integration);
    }

    @Override
    public void testConnection(Integration integration) {
        portainerService.testConnection(integration);
    }

    @Override
    public Topology topology(Integration integration) {
        return portainerService.getTopology(integration);
    }
}
