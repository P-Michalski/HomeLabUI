package com.example.backend.application.service.integrations.prowlarr;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class ProwlarrAdapter implements IntegrationAdapter {
    private final ProwlarrService prowlarrService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.PROWLARR;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case PROWLARR_OVERVIEW -> prowlarrService.getOverview(integration);
            case PROWLARR_INDEXERS -> prowlarrService.getIndexers(integration);
            case PROWLARR_APPLICATIONS -> prowlarrService.getApplications(integration);
            case PROWLARR_HISTORY -> prowlarrService.getHistory(integration);
            case PROWLARR_HEALTH -> prowlarrService.getHealth(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        prowlarrService.testConnection(integration);
    }
}
