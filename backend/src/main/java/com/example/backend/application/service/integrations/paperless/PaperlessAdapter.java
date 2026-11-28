package com.example.backend.application.service.integrations.paperless;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class PaperlessAdapter implements IntegrationAdapter {
    private final PaperlessService paperlessService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.PAPERLESS;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case PAPERLESS_OVERVIEW -> paperlessService.getOverview(integration);
            case PAPERLESS_INBOX -> paperlessService.getInbox(integration);
            case PAPERLESS_RECENT -> paperlessService.getRecent(integration);
            case PAPERLESS_TASKS -> paperlessService.getTasks(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        paperlessService.runAction(integration, action, params == null ? null : params.get("id"));
    }

    @Override
    public void testConnection(Integration integration) {
        paperlessService.testConnection(integration);
    }
}
