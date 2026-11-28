package com.example.backend.application.service.integrations.tailnet;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class TailscaleAdapter implements IntegrationAdapter {
    private final TailscaleService tailscaleService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.TAILSCALE;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case TAILSCALE_OVERVIEW -> tailscaleService.getOverview(integration);
            case TAILSCALE_DEVICES -> tailscaleService.getDevices(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Tailscale widgets have no actions.");
    }

    @Override
    public void testConnection(Integration integration) {
        tailscaleService.testConnection(integration);
    }
}
