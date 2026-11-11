package com.example.backend.application.service.integrations.qbittorrent;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class QBittorrentAdapter implements IntegrationAdapter {
    private final QBittorrentService qBittorrentService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.QBITTORRENT;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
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
    public void testConnection(Integration integration) {
        qBittorrentService.testConnection(integration);
    }
}
