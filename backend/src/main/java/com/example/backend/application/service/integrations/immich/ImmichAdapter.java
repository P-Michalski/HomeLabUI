package com.example.backend.application.service.integrations.immich;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class ImmichAdapter implements IntegrationAdapter {
    private final ImmichService immichService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.IMMICH;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case IMMICH_OVERVIEW -> immichService.getOverview(integration);
            case IMMICH_STORAGE -> immichService.getStorage(integration);
            case IMMICH_USERS -> immichService.getUsers(integration);
            case IMMICH_QUEUES -> immichService.getQueues(integration);
            case IMMICH_VERSION -> immichService.getVersion(integration);
            case IMMICH_ALBUMS -> immichService.getAlbums(integration);
            case IMMICH_LIBRARIES -> immichService.getLibraries(integration);
            case IMMICH_FEATURES -> immichService.getFeatures(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        immichService.testConnection(integration);
    }
}
