package com.example.backend.application.service.integrations.authentik;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class AuthentikAdapter implements IntegrationAdapter {
    private final AuthentikService authentikService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.AUTHENTIK;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case AUTHENTIK_OVERVIEW -> authentikService.getOverview(integration);
            case AUTHENTIK_SIGN_INS -> authentikService.getSignIns(integration);
            case AUTHENTIK_APPLICATIONS -> authentikService.getApplications(integration);
            case AUTHENTIK_OUTPOSTS -> authentikService.getOutposts(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("authentik widgets have no actions.");
    }

    @Override
    public void testConnection(Integration integration) {
        authentikService.testConnection(integration);
    }
}
