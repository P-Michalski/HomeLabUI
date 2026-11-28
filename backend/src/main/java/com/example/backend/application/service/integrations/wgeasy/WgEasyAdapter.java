package com.example.backend.application.service.integrations.wgeasy;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.WidgetType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class WgEasyAdapter implements IntegrationAdapter {
    private final WgEasyService wgEasyService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.WG_EASY;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case WG_EASY_OVERVIEW -> wgEasyService.getOverview(integration);
            case WG_EASY_CLIENTS -> wgEasyService.getClients(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    /** "enable" and "disable" on the client list, with the client's id. */
    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        if (widget.getType() != WidgetType.WG_EASY_CLIENTS || !("enable".equals(action) || "disable".equals(action))) {
            throw new IllegalStateException("Unknown action.");
        }
        Object id = params == null ? null : params.get("id");
        wgEasyService.setEnabled(integration, id == null ? null : String.valueOf(id), "enable".equals(action));
    }

    @Override
    public void testConnection(Integration integration) {
        wgEasyService.testConnection(integration);
    }
}
