package com.example.backend.application.service.integrations.unifi;

import com.example.backend.application.service.map.Topology;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class UnifiAdapter implements IntegrationAdapter {
    private final UnifiService unifiService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.UNIFI;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case UNIFI_OVERVIEW -> unifiService.getOverview(integration);
            case UNIFI_DEVICES -> unifiService.getDevices(integration);
            case UNIFI_CLIENTS -> unifiService.getClients(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        String mac = params == null || params.get("mac") == null ? null : String.valueOf(params.get("mac"));
        switch (action) {
            case "restart" -> unifiService.restartDevice(integration, mac);
            case "upgrade" -> unifiService.upgradeDevice(integration, mac);
            default -> throw new IllegalStateException("Unsupported action: " + action);
        }
    }

    @Override
    public void testConnection(Integration integration) {
        unifiService.testConnection(integration);
    }

    @Override
    public Topology topology(Integration integration) {
        return unifiService.getTopology(integration);
    }
}
