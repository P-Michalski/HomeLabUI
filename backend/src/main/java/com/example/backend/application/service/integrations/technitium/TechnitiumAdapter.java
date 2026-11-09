package com.example.backend.application.service.integrations.technitium;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class TechnitiumAdapter implements IntegrationAdapter {
    private final TechnitiumService technitiumService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.TECHNITIUM;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case TECHNITIUM_OVERVIEW -> technitiumService.getOverview(integration);
            case TECHNITIUM_TOP_DOMAINS -> technitiumService.getTopDomains(integration);
            case TECHNITIUM_TOP_BLOCKED -> technitiumService.getTopBlocked(integration);
            case TECHNITIUM_TOP_CLIENTS -> technitiumService.getTopClients(integration);
            case TECHNITIUM_ZONES -> technitiumService.getZones(integration);
            case TECHNITIUM_UPDATES -> technitiumService.getUpdates(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        technitiumService.testConnection(integration);
    }
}
