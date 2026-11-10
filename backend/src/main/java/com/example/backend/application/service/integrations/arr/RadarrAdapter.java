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
public class RadarrAdapter implements IntegrationAdapter {
    private final ArrService arrService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.RADARR;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case RADARR_OVERVIEW -> arrService.getOverview(ArrService.Kind.RADARR, integration);
            case RADARR_LIBRARY -> arrService.getLibrary(ArrService.Kind.RADARR, integration);
            case RADARR_QUEUE -> arrService.getQueue(ArrService.Kind.RADARR, integration);
            case RADARR_UPCOMING -> arrService.getUpcoming(ArrService.Kind.RADARR, integration);
            case RADARR_MISSING -> arrService.getMissing(ArrService.Kind.RADARR, integration);
            case RADARR_HEALTH -> arrService.getHealth(ArrService.Kind.RADARR, integration);
            case RADARR_DISKS -> arrService.getDisks(ArrService.Kind.RADARR, integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        arrService.testConnection(ArrService.Kind.RADARR, integration);
    }
}
