package com.example.backend.application.service.integrations.pulse;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class PulseAdapter implements IntegrationAdapter {
    private final PulseService pulseService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.PULSE;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case PULSE_OVERVIEW -> pulseService.getOverview(integration);
            case PULSE_ATTENTION -> pulseService.getAttention(integration);
            case PULSE_RESOURCES, PULSE_TOP_USAGE -> pulseService.getResources(integration);
            case PULSE_STORAGE -> pulseService.getStorage(integration);
            case PULSE_ALERTS -> pulseService.getActiveAlerts(integration);
            case PULSE_ALERT_HISTORY -> pulseService.getAlertHistory(integration);
            case PULSE_UPDATES -> pulseService.getUpdates(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        pulseService.testConnection(integration);
    }
}
