package com.example.backend.application.service.integrations.qbittorrent;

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
public class QBittorrentAdapter implements IntegrationAdapter {
    private static final List<Metric> HISTORY = List.of(new Metric("download", "Download"), new Metric("upload", "Upload"));

    private final QBittorrentService qBittorrentService;
    private final MetricHistoryService metricHistoryService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.QBITTORRENT;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case QBITTORRENT_HISTORY -> metricHistoryService.getHistory(integration.getId(), MetricHistoryService.period(widget), HISTORY);
            case QBITTORRENT_OVERVIEW -> qBittorrentService.getOverview(integration);
            case QBITTORRENT_TORRENTS -> qBittorrentService.getTorrents(integration);
            case QBITTORRENT_ACTIVE -> qBittorrentService.getActive(integration);
            case QBITTORRENT_PROBLEMS -> qBittorrentService.getProblems(integration);
            case QBITTORRENT_CATEGORIES -> qBittorrentService.getCategories(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        String hash = params == null ? null : String.valueOf(params.get("hash"));
        switch (action) {
            case "pause" -> qBittorrentService.setPaused(integration, hash, true);
            case "resume" -> qBittorrentService.setPaused(integration, hash, false);
            default -> throw new IllegalStateException("Unsupported action: " + action);
        }
    }

    @Override
    public Map<String, Double> collectMetrics(Integration integration) {
        return qBittorrentService.collectMetrics(integration);
    }

    @Override
    public void testConnection(Integration integration) {
        qBittorrentService.testConnection(integration);
    }
}
