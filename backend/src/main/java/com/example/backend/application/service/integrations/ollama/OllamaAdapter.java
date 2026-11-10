package com.example.backend.application.service.integrations.ollama;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class OllamaAdapter implements IntegrationAdapter {
    private final OllamaService ollamaService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.OLLAMA;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case OLLAMA_OVERVIEW -> ollamaService.getOverview(integration);
            case OLLAMA_MODELS -> ollamaService.getModels(integration);
            case OLLAMA_RUNNING -> ollamaService.getRunning(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        ollamaService.testConnection(integration);
    }
}
