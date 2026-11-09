package com.example.backend.application.service.integrations.gitea;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class GiteaAdapter implements IntegrationAdapter {
    private final GiteaService giteaService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.GITEA;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case GITEA_OVERVIEW -> giteaService.getOverview(integration);
            case GITEA_REPOSITORIES -> giteaService.getRepositories(integration);
            case GITEA_ISSUES -> giteaService.getIssues(integration);
            case GITEA_PULL_REQUESTS -> giteaService.getPullRequests(integration);
            case GITEA_NOTIFICATIONS -> giteaService.getNotifications(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        giteaService.testConnection(integration);
    }
}
