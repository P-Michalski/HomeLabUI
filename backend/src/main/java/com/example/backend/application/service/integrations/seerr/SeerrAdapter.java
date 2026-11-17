package com.example.backend.application.service.integrations.seerr;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class SeerrAdapter implements IntegrationAdapter {
    private final SeerrService seerrService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.JELLYSEERR;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case JELLYSEERR_OVERVIEW -> seerrService.getOverview(integration);
            case JELLYSEERR_REQUESTS -> seerrService.getRequests(integration);
            case JELLYSEERR_PENDING -> seerrService.getPending(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        seerrService.decide(integration, action, params == null ? null : params.get("id"));
    }

    @Override
    public void testConnection(Integration integration) {
        seerrService.testConnection(integration);
    }
}
