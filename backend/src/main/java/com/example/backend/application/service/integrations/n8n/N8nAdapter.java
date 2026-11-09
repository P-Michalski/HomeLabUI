package com.example.backend.application.service.integrations.n8n;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class N8nAdapter implements IntegrationAdapter {
    private final N8nService n8nService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.N8N;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case N8N_OVERVIEW -> n8nService.getOverview(integration);
            case N8N_WORKFLOWS -> n8nService.getWorkflows(integration);
            case N8N_EXECUTIONS, N8N_FAILED_EXECUTIONS -> n8nService.getExecutions(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        n8nService.testConnection(integration);
    }
}
