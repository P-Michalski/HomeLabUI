package com.example.backend.application.service.integrations.wud;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class WhatsUpDockerAdapter implements IntegrationAdapter {
    private final WhatsUpDockerService whatsUpDockerService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.WHATS_UP_DOCKER;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case WHATS_UP_DOCKER_OVERVIEW -> whatsUpDockerService.getOverview(integration);
            case WHATS_UP_DOCKER_UPDATES, WHATS_UP_DOCKER_CONTAINERS -> whatsUpDockerService.getContainers(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        if (!"update".equals(action) || params == null) {
            throw new IllegalStateException("Unsupported action: " + action);
        }
        whatsUpDockerService.update(integration, String.valueOf(params.get("id")), String.valueOf(params.get("trigger")));
    }

    @Override
    public void testConnection(Integration integration) {
        whatsUpDockerService.testConnection(integration);
    }
}
