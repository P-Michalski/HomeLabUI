package com.example.backend.application.service.integrations.docker;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.map.Topology;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class DockerAdapter implements IntegrationAdapter {
    private final DockerService dockerService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.DOCKER;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case DOCKER_OVERVIEW -> dockerService.getOverview(integration);
            case DOCKER_CONTAINERS -> dockerService.getContainers(integration);
            case DOCKER_STACKS -> dockerService.getStacks(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        Object id = params == null ? null : params.get("id");
        dockerService.control(integration, action, id == null ? null : id.toString());
    }

    @Override
    public Topology topology(Integration integration) {
        return dockerService.getTopology(integration);
    }

    @Override
    public void testConnection(Integration integration) {
        dockerService.testConnection(integration);
    }
}
