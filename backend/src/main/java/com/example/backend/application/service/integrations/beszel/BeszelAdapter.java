package com.example.backend.application.service.integrations.beszel;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class BeszelAdapter implements IntegrationAdapter {
    private final BeszelService beszelService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.BESZEL;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case BESZEL_OVERVIEW -> beszelService.getOverview(integration);
            case BESZEL_SYSTEMS -> beszelService.getSystems(integration);
            case BESZEL_CONTAINERS -> beszelService.getContainers(integration);
            case BESZEL_ALERTS -> beszelService.getAlerts(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        beszelService.testConnection(integration);
    }
}
