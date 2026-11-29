package com.example.backend.application.service.integrations.antigravity;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.antigravity.AntigravityTask.Review;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class AntigravityAdapter implements IntegrationAdapter {
    private final AntigravityService antigravityService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.ANTIGRAVITY;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case ANTIGRAVITY_OVERVIEW -> antigravityService.getOverview(integration);
            case ANTIGRAVITY_NEW_TASK -> antigravityService.getNewTaskForm(integration);
            case ANTIGRAVITY_TASKS -> antigravityService.getTasks(integration);
            case ANTIGRAVITY_REVIEW -> antigravityService.getReview(integration);
            case ANTIGRAVITY_ENVIRONMENTS -> antigravityService.getEnvironments(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        switch (String.valueOf(action)) {
            case "create" -> antigravityService.createTask(integration, params);
            case "reply" -> antigravityService.reply(integration, params);
            case "cancel" -> antigravityService.cancel(integration, params);
            case "accept" -> antigravityService.review(integration, params, Review.ACCEPTED);
            case "reject" -> antigravityService.review(integration, params, Review.REJECTED);
            case "remove" -> antigravityService.remove(integration, params);
            case "deleteEnvironment" -> antigravityService.deleteEnvironment(integration, params);
            default -> throw new IllegalStateException("Unsupported action: " + action);
        }
    }

    @Override
    public void testConnection(Integration integration) {
        antigravityService.testConnection(integration);
    }
}
