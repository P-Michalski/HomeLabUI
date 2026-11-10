package com.example.backend.application.service.integrations.miniflux;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class MinifluxAdapter implements IntegrationAdapter {
    private final MinifluxService minifluxService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.MINIFLUX;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case MINIFLUX_OVERVIEW -> minifluxService.getOverview(integration);
            case MINIFLUX_FEEDS -> minifluxService.getFeeds(integration);
            case MINIFLUX_CATEGORIES -> minifluxService.getCategories(integration);
            case MINIFLUX_UNREAD -> minifluxService.getUnread(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        minifluxService.testConnection(integration);
    }
}
