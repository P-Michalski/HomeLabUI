package com.example.backend.application.service.integrations.bazarr;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class BazarrAdapter implements IntegrationAdapter {
    private final BazarrService bazarrService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.BAZARR;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case BAZARR_OVERVIEW -> bazarrService.getOverview(integration);
            case BAZARR_WANTED -> bazarrService.getWanted(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    /** The only action is "search": look for every missing subtitle now. */
    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        if (!"search".equals(action)) throw new IllegalStateException("Unsupported action: " + action);
        bazarrService.searchMissing(integration);
    }

    @Override
    public void testConnection(Integration integration) {
        bazarrService.testConnection(integration);
    }
}
