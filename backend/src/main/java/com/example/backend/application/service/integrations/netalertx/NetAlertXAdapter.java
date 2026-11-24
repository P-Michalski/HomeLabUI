package com.example.backend.application.service.integrations.netalertx;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class NetAlertXAdapter implements IntegrationAdapter {
    private final NetAlertXService netAlertXService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.NETALERTX;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case NETALERTX_OVERVIEW -> netAlertXService.getOverview(integration);
            case NETALERTX_DEVICES -> netAlertXService.getDevices(integration);
            case NETALERTX_NEW_DEVICES -> netAlertXService.getNewDevices(integration);
            case NETALERTX_EVENTS -> netAlertXService.getEvents(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    /** The only action is "known": stop listing a device as new. */
    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        if (!"known".equals(action)) throw new IllegalStateException("Unsupported action: " + action);
        Object mac = params == null ? null : params.get("mac");
        netAlertXService.markKnown(integration, mac == null ? null : mac.toString());
    }

    @Override
    public void testConnection(Integration integration) {
        netAlertXService.testConnection(integration);
    }
}
