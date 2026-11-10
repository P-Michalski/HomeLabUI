package com.example.backend.application.service.integrations.jellyfin;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class JellyfinAdapter implements IntegrationAdapter {
    private final JellyfinService jellyfinService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.JELLYFIN;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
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
    public void testConnection(Integration integration) {
        jellyfinService.testConnection(integration);
    }
}
