package com.example.backend.application.service.integrations.gotify;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class GotifyAdapter implements IntegrationAdapter {
    private final GotifyService gotifyService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.GOTIFY;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case GOTIFY_OVERVIEW -> gotifyService.getOverview(integration);
            case GOTIFY_APPLICATIONS -> gotifyService.getApplications(integration);
            case GOTIFY_MESSAGES, GOTIFY_HIGH_PRIORITY -> gotifyService.getMessages(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        gotifyService.testConnection(integration);
    }
}
