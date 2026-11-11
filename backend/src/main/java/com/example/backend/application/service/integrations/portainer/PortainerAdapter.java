package com.example.backend.application.service.integrations.portainer;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class PortainerAdapter implements IntegrationAdapter {
    private final PortainerService portainerService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.PORTAINER;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case PORTAINER_OVERVIEW -> portainerService.getOverview(integration);
            case PORTAINER_ENVIRONMENTS -> portainerService.getEnvironments(integration);
            case PORTAINER_STACKS -> portainerService.getStacks(integration);
            case PORTAINER_CONTAINERS, PORTAINER_STOPPED_CONTAINERS -> portainerService.getContainers(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        long endpointId = params != null && params.get("endpointId") instanceof Number number ? number.longValue() : -1;
        portainerService.controlContainer(integration, action, endpointId, params == null ? null : String.valueOf(params.get("containerId")));
    }

    @Override
    public void testConnection(Integration integration) {
        portainerService.testConnection(integration);
    }
}
