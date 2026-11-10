package com.example.backend.application.service.integrations.glances;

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
public class GlancesAdapter implements IntegrationAdapter {
    private static final List<Metric> HISTORY = List.of(new Metric("cpu", "CPU"), new Metric("memory", "Memory"));

    private final GlancesService glancesService;
    private final MetricHistoryService metricHistoryService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.GLANCES;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case GLANCES_HISTORY -> metricHistoryService.getHistory(integration.getId(), MetricHistoryService.period(widget), HISTORY);
            case GLANCES_OVERVIEW -> glancesService.getOverview(integration);
            case GLANCES_FILESYSTEMS -> glancesService.getFileSystems(integration);
            case GLANCES_NETWORK -> glancesService.getNetwork(integration);
            case GLANCES_CONTAINERS -> glancesService.getContainers(integration);
            case GLANCES_PROCESSES -> glancesService.getProcesses(integration);
            case GLANCES_SENSORS -> glancesService.getSensors(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public Map<String, Double> collectMetrics(Integration integration) {
        return glancesService.collectMetrics(integration);
    }

    @Override
    public void testConnection(Integration integration) {
        glancesService.testConnection(integration);
    }
}
