package com.example.backend.application.service.integrations.healthchecks;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class HealthchecksAdapter implements IntegrationAdapter {
    private final HealthchecksService healthchecksService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.HEALTHCHECKS;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case HEALTHCHECKS_OVERVIEW -> healthchecksService.getOverview(integration);
            case HEALTHCHECKS_CHECKS -> healthchecksService.getChecks(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        Object id = params == null ? null : params.get("id");
        healthchecksService.control(integration, action, id == null ? null : id.toString());
    }

    @Override
    public void testConnection(Integration integration) {
        healthchecksService.testConnection(integration);
    }
}
