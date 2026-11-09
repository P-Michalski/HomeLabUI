package com.example.backend.application.service.integrations.nextcloud;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class NextcloudAdapter implements IntegrationAdapter {
    private final NextcloudService nextcloudService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.NEXTCLOUD;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case NEXTCLOUD_OVERVIEW -> nextcloudService.getOverview(integration);
            case NEXTCLOUD_SYSTEM -> nextcloudService.getSystem(integration);
            case NEXTCLOUD_ACTIVITY -> nextcloudService.getActivity(integration);
            case NEXTCLOUD_STORAGE -> nextcloudService.getStorage(integration);
            case NEXTCLOUD_SHARES -> nextcloudService.getShares(integration);
            case NEXTCLOUD_ACCOUNTS -> nextcloudService.getAccounts(integration);
            case NEXTCLOUD_UPDATES -> nextcloudService.getUpdates(integration);
            case NEXTCLOUD_NOTIFICATIONS -> nextcloudService.getNotifications(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        nextcloudService.testConnection(integration);
    }
}
