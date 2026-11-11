package com.example.backend.application.service.integrations.netdata;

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
public class NetdataAdapter implements IntegrationAdapter {
    private static final List<Metric> HISTORY = List.of(new Metric("cpu", "CPU"), new Metric("memory", "Memory"));

    private final NetdataService netdataService;
    private final MetricHistoryService metricHistoryService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.NETDATA;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case NETDATA_HISTORY -> metricHistoryService.getHistory(integration.getId(), MetricHistoryService.period(widget), HISTORY);
            case NETDATA_OVERVIEW -> netdataService.getOverview(integration);
            case NETDATA_ALARMS -> netdataService.getAlarms(integration);
            case NETDATA_THROUGHPUT -> netdataService.getThroughput(integration);
            case NETDATA_DISK_SPACE -> netdataService.getDiskSpace(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public Map<String, Double> collectMetrics(Integration integration) {
        return netdataService.collectMetrics(integration);
    }

    @Override
    public void testConnection(Integration integration) {
        netdataService.testConnection(integration);
    }
}
