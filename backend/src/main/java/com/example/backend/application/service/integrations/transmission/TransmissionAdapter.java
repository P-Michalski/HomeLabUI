package com.example.backend.application.service.integrations.transmission;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class TransmissionAdapter implements IntegrationAdapter {
    private final TransmissionService transmissionService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.TRANSMISSION;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case TRANSMISSION_OVERVIEW -> transmissionService.getOverview(integration);
            case TRANSMISSION_TORRENTS -> transmissionService.getTorrents(integration);
            case TRANSMISSION_ACTIVE -> transmissionService.getActive(integration);
            case TRANSMISSION_PROBLEMS -> transmissionService.getProblems(integration);
            case TRANSMISSION_LABELS -> transmissionService.getLabels(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        transmissionService.testConnection(integration);
    }
}
