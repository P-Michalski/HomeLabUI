package com.example.backend.application.service.integrations.syncthing;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class SyncthingAdapter implements IntegrationAdapter {
    private final SyncthingService syncthingService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.SYNCTHING;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case SYNCTHING_OVERVIEW -> syncthingService.getOverview(integration);
            case SYNCTHING_FOLDERS -> syncthingService.getFolders(integration);
            case SYNCTHING_DEVICES -> syncthingService.getDevices(integration);
            case SYNCTHING_NETWORK -> syncthingService.getNetwork(integration);
            case SYNCTHING_ERRORS -> syncthingService.getErrors(integration);
            case SYNCTHING_UPDATE -> syncthingService.getUpdate(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        syncthingService.testConnection(integration);
    }
}
