package com.example.backend.application.service.integrations.navidrome;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class NavidromeAdapter implements IntegrationAdapter {
    private final NavidromeService navidromeService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.NAVIDROME;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case NAVIDROME_OVERVIEW -> navidromeService.getOverview(integration);
            case NAVIDROME_NOW_PLAYING -> navidromeService.getNowPlaying(integration);
            case NAVIDROME_RECENT_ALBUMS -> navidromeService.getRecentAlbums(integration);
            case NAVIDROME_GENRES -> navidromeService.getGenres(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        navidromeService.testConnection(integration);
    }
}
