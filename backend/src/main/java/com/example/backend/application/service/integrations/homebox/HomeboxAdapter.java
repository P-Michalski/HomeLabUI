package com.example.backend.application.service.integrations.homebox;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class HomeboxAdapter implements IntegrationAdapter {
    private final HomeboxService homeboxService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.HOMEBOX;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case HOMEBOX_OVERVIEW -> homeboxService.getOverview(integration);
            case HOMEBOX_ITEMS -> homeboxService.getItems(integration);
            case HOMEBOX_WARRANTIES -> homeboxService.getWarranties(integration);
            case HOMEBOX_MAINTENANCE -> homeboxService.getMaintenance(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        homeboxService.testConnection(integration);
    }
}
