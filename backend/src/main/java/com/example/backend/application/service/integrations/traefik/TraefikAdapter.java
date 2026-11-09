package com.example.backend.application.service.integrations.traefik;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class TraefikAdapter implements IntegrationAdapter {
    private final TraefikService traefikService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.TRAEFIK;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case TRAEFIK_OVERVIEW -> traefikService.getOverview(integration);
            case TRAEFIK_PROBLEMS -> traefikService.getProblems(integration);
            case TRAEFIK_HTTP_ROUTERS -> traefikService.getHttpRouters(integration);
            case TRAEFIK_TCP_UDP_ROUTERS -> traefikService.getTcpUdpRouters(integration);
            case TRAEFIK_SERVICES -> traefikService.getServices(integration);
            case TRAEFIK_ENTRYPOINTS -> traefikService.getEntryPoints(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        traefikService.testConnection(integration);
    }
}
