package com.example.backend.application.service.integrations.npm;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class NginxProxyManagerAdapter implements IntegrationAdapter {
    private final NginxProxyManagerService service;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.NGINX_PROXY_MANAGER;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case NPM_OVERVIEW -> service.getOverview(integration);
            case NPM_PROXY_HOSTS -> service.getProxyHosts(integration);
            case NPM_REDIRECTS -> service.getRedirects(integration);
            case NPM_STREAMS -> service.getStreams(integration);
            case NPM_DEAD_HOSTS -> service.getDeadHosts(integration);
            case NPM_CERTIFICATES -> service.getCertificates(integration);
            case NPM_ACCESS_LISTS -> service.getAccessLists(integration);
            case NPM_AUDIT_LOG -> service.getAudit(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        service.testConnection(integration);
    }
}
