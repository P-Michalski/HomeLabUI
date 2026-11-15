package com.example.backend.application.service.integrations.homeassistant;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class HomeAssistantAdapter implements IntegrationAdapter {
    private final HomeAssistantService homeAssistantService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.HOME_ASSISTANT;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case HOME_ASSISTANT_OVERVIEW -> homeAssistantService.getOverview(integration);
            case HOME_ASSISTANT_UNAVAILABLE -> homeAssistantService.getUnavailable(integration);
            case HOME_ASSISTANT_UPDATES -> homeAssistantService.getUpdates(integration);
            case HOME_ASSISTANT_AUTOMATIONS -> homeAssistantService.getAutomations(integration);
            case HOME_ASSISTANT_ACTIVITY -> homeAssistantService.getActivity(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        String entityId = params == null || params.get("entityId") == null ? null : String.valueOf(params.get("entityId"));
        switch (action) {
            case "enable" -> homeAssistantService.callAutomationService(integration, "turn_on", entityId);
            case "disable" -> homeAssistantService.callAutomationService(integration, "turn_off", entityId);
            case "run" -> homeAssistantService.callAutomationService(integration, "trigger", entityId);
            case "install-update" -> homeAssistantService.installUpdate(integration, entityId);
            default -> throw new IllegalStateException("Unsupported action: " + action);
        }
    }

    @Override
    public void testConnection(Integration integration) {
        homeAssistantService.testConnection(integration);
    }
}
