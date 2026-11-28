package com.example.backend.application.service.integrations.nut;

import com.example.backend.application.dto.integrations.metrics.MetricHistory.Metric;
import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.integrations.core.MetricHistoryService;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.WidgetType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class NutAdapter implements IntegrationAdapter {
    private final NutService nutService;
    private final MetricHistoryService metricHistoryService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.NUT;
    }

    private static String chosenUps(DashboardWidget widget) {
        Object ups = widget.getSettings() == null ? null : widget.getSettings().get("target");
        if (ups == null || ups.toString().isBlank()) {
            throw new IllegalStateException("Choose what this widget should show in its settings.");
        }
        return ups.toString();
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case NUT_UPS_LIST -> nutService.getUpsList(integration);
            case NUT_UPS -> nutService.getUps(integration, chosenUps(widget));
            case NUT_HISTORY -> metricHistoryService.getHistory(integration.getId(), MetricHistoryService.period(widget), history(integration));
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    /** Charge and load of each UPS the server has now. */
    private List<Metric> history(Integration integration) {
        List<Metric> metrics = new ArrayList<>();
        nutService.getUpsList(integration).forEach(ups -> {
            metrics.add(new Metric("charge." + ups.name(), ups.name() + " battery"));
            metrics.add(new Metric("load." + ups.name(), ups.name() + " load"));
        });
        return metrics;
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("NUT widgets have no actions.");
    }

    @Override
    public List<WidgetOptionDto> getWidgetOptions(DashboardWidget widget, Integration integration) {
        return widget.getType() == WidgetType.NUT_UPS ? nutService.getUpsOptions(integration) : List.of();
    }

    @Override
    public Map<String, Double> collectMetrics(Integration integration) {
        return nutService.collectMetrics(integration);
    }

    @Override
    public void testConnection(Integration integration) {
        nutService.testConnection(integration);
    }
}
