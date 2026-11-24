package com.example.backend.application.service.integrations.dockge;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class DockgeAdapter implements IntegrationAdapter {
    private final DockgeService dockgeService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.DOCKGE;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case DOCKGE_OVERVIEW -> dockgeService.getOverview(integration);
            case DOCKGE_STACKS -> dockgeService.getStacks(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    /** start, stop or restart one stack, given as "stack". */
    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        Object stack = params == null ? null : params.get("stack");
        dockgeService.control(integration, action, stack == null ? null : stack.toString());
    }

    @Override
    public void testConnection(Integration integration) {
        dockgeService.testConnection(integration);
    }
}
