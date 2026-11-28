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
public class HeadscaleAdapter implements IntegrationAdapter {
    private final HeadscaleService headscaleService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.HEADSCALE;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case HEADSCALE_OVERVIEW -> headscaleService.getOverview(integration);
            case HEADSCALE_NODES -> headscaleService.getNodes(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Headscale widgets have no actions.");
    }

    @Override
    public void testConnection(Integration integration) {
        headscaleService.testConnection(integration);
    }
}
