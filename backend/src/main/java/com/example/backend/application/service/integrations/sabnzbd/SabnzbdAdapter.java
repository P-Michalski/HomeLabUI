package com.example.backend.application.service.integrations.sabnzbd;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class SabnzbdAdapter implements IntegrationAdapter {
    private final SabnzbdService sabnzbdService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.SABNZBD;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case SABNZBD_OVERVIEW -> sabnzbdService.getOverview(integration);
            case SABNZBD_QUEUE -> sabnzbdService.getQueue(integration);
            case SABNZBD_HISTORY -> sabnzbdService.getHistory(integration);
            case SABNZBD_WARNINGS -> sabnzbdService.getWarnings(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        sabnzbdService.testConnection(integration);
    }
}
