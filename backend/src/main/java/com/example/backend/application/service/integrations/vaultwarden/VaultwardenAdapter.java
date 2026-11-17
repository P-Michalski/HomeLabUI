package com.example.backend.application.service.integrations.vaultwarden;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class VaultwardenAdapter implements IntegrationAdapter {
    private final VaultwardenService vaultwardenService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.VAULTWARDEN;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case VAULTWARDEN_OVERVIEW -> vaultwardenService.getOverview(integration);
            case VAULTWARDEN_USERS -> vaultwardenService.getUsers(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Vaultwarden widgets have no actions.");
    }

    @Override
    public void testConnection(Integration integration) {
        vaultwardenService.testConnection(integration);
    }
}
