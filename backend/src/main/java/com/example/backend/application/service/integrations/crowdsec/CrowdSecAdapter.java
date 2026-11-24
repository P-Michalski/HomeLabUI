package com.example.backend.application.service.integrations.crowdsec;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class CrowdSecAdapter implements IntegrationAdapter {
    private final CrowdSecService crowdSecService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.CROWDSEC;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case CROWDSEC_OVERVIEW -> crowdSecService.getOverview(integration);
            case CROWDSEC_DECISIONS -> crowdSecService.getDecisions(integration);
            case CROWDSEC_ALERTS -> crowdSecService.getAlerts(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    /** The only action is "unban": delete one active decision. */
    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        if (!"unban".equals(action)) throw new IllegalStateException("Unsupported action: " + action);
        Object id = params == null ? null : params.get("id");
        long decision;
        try {
            decision = Long.parseLong(String.valueOf(id));
        } catch (NumberFormatException e) {
            throw new IllegalStateException("That is not a CrowdSec decision.");
        }
        crowdSecService.deleteDecision(integration, decision);
    }

    @Override
    public void testConnection(Integration integration) {
        crowdSecService.testConnection(integration);
    }
}
