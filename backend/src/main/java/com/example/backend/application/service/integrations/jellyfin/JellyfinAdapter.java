package com.example.backend.application.service.integrations.jellyfin;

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
public class JellyfinAdapter implements IntegrationAdapter {
    private static final List<Metric> HISTORY = List.of(new Metric("playing", "Playing"));

    private final JellyfinService jellyfinService;
    private final MetricHistoryService metricHistoryService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.JELLYFIN;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case JELLYFIN_HISTORY -> metricHistoryService.getHistory(integration.getId(), MetricHistoryService.period(widget), HISTORY);
            case JELLYFIN_OVERVIEW -> jellyfinService.getOverview(integration);
            case JELLYFIN_NOW_PLAYING -> jellyfinService.getNowPlaying(integration);
            case JELLYFIN_LIBRARIES -> jellyfinService.getLibraries(integration);
            case JELLYFIN_RECENTLY_ADDED -> jellyfinService.getRecentlyAdded(integration);
            case JELLYFIN_ACTIVITY -> jellyfinService.getActivity(integration);
            case JELLYFIN_TASKS -> jellyfinService.getTasks(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public Map<String, Double> collectMetrics(Integration integration) {
        return jellyfinService.collectMetrics(integration);
    }

    @Override
    public void testConnection(Integration integration) {
        jellyfinService.testConnection(integration);
    }
}
