package com.example.backend.application.service.integrations.backrest;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class BackrestAdapter implements IntegrationAdapter {
    private final BackrestService backrestService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.BACKREST;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case BACKREST_OVERVIEW -> backrestService.getOverview(integration);
            case BACKREST_PLANS -> backrestService.getPlans(integration);
            case BACKREST_BACKUPS -> backrestService.getBackups(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    /** The only action is "backup": run one plan now. */
    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        if (!"backup".equals(action)) throw new IllegalStateException("Unsupported action: " + action);
        Object plan = params == null ? null : params.get("plan");
        backrestService.backupNow(integration, plan == null ? null : plan.toString());
    }

    @Override
    public void testConnection(Integration integration) {
        backrestService.testConnection(integration);
    }
}
