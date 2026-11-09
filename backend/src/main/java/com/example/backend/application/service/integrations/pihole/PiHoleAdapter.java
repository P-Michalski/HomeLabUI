package com.example.backend.application.service.integrations.pihole;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class PiHoleAdapter implements IntegrationAdapter {
    private final PiHoleService piHoleService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.PIHOLE;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case PIHOLE_OVERVIEW -> piHoleService.getOverview(integration);
            case PIHOLE_TOP_DOMAINS -> piHoleService.getTopDomains(integration);
            case PIHOLE_TOP_BLOCKED -> piHoleService.getTopBlocked(integration);
            case PIHOLE_TOP_CLIENTS -> piHoleService.getTopClients(integration);
            case PIHOLE_UPSTREAMS -> piHoleService.getUpstreams(integration);
            case PIHOLE_UPDATES -> piHoleService.getUpdates(integration);
            case PIHOLE_MESSAGES -> piHoleService.getMessages(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        piHoleService.testConnection(integration);
    }
}
