package com.example.backend.application.service.integrations.changedetection;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class ChangedetectionAdapter implements IntegrationAdapter {
    private final ChangedetectionService changedetectionService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.CHANGEDETECTION;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case CHANGEDETECTION_OVERVIEW -> changedetectionService.getOverview(integration);
            case CHANGEDETECTION_WATCHES, CHANGEDETECTION_CHANGES, CHANGEDETECTION_ERRORS -> changedetectionService.getWatches(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        changedetectionService.testConnection(integration);
    }
}
