package com.example.backend.application.service.integrations.arr;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class LidarrAdapter implements IntegrationAdapter {
    private final ArrService arrService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.LIDARR;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case LIDARR_OVERVIEW -> arrService.getOverview(ArrService.Kind.LIDARR, integration);
            case LIDARR_LIBRARY -> arrService.getLibrary(ArrService.Kind.LIDARR, integration);
            case LIDARR_QUEUE -> arrService.getQueue(ArrService.Kind.LIDARR, integration);
            case LIDARR_UPCOMING -> arrService.getUpcoming(ArrService.Kind.LIDARR, integration);
            case LIDARR_MISSING -> arrService.getMissing(ArrService.Kind.LIDARR, integration);
            case LIDARR_HEALTH -> arrService.getHealth(ArrService.Kind.LIDARR, integration);
            case LIDARR_DISKS -> arrService.getDisks(ArrService.Kind.LIDARR, integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        arrService.testConnection(ArrService.Kind.LIDARR, integration);
    }
}
