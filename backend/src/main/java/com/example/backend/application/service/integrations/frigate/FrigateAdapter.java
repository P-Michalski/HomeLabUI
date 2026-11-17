package com.example.backend.application.service.integrations.frigate;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class FrigateAdapter implements IntegrationAdapter {
    private final FrigateService frigateService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.FRIGATE;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case FRIGATE_OVERVIEW -> frigateService.getOverview(integration);
            case FRIGATE_CAMERAS -> frigateService.getCameras(integration);
            case FRIGATE_EVENTS -> frigateService.getEvents(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Frigate widgets have no actions.");
    }

    @Override
    public void testConnection(Integration integration) {
        frigateService.testConnection(integration);
    }
}
