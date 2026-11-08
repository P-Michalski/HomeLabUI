package com.example.backend.application.service.integrations.uptimekuma;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class UptimeKumaAdapter implements IntegrationAdapter {
    private final UptimeKumaService uptimeKumaService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.UPTIME_KUMA;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case UPTIME_KUMA_OVERVIEW, UPTIME_KUMA_MONITORS, UPTIME_KUMA_PROBLEMS, UPTIME_KUMA_UPTIME,
                 UPTIME_KUMA_RESPONSE_TIMES, UPTIME_KUMA_CERTIFICATES -> uptimeKumaService.getMonitors(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(
            DashboardWidget widget,
            Integration integration,
            String action,
            Map<String, Object> params) {
        throw new UnsupportedOperationException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        uptimeKumaService.getMonitors(integration);
    }
}
