package com.example.backend.application.service.integrations.speedtest;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class SpeedtestAdapter implements IntegrationAdapter {
    private final SpeedtestService speedtestService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.SPEEDTEST_TRACKER;
    }

    private static String period(DashboardWidget widget) {
        Object period = widget.getSettings() == null ? null : widget.getSettings().get("period");
        return period == null ? null : period.toString();
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case SPEEDTEST_LATEST -> speedtestService.getLatest(integration);
            case SPEEDTEST_HISTORY -> speedtestService.getHistory(integration, period(widget));
            case SPEEDTEST_STATS -> speedtestService.getStats(integration, period(widget));
            case SPEEDTEST_RESULTS -> speedtestService.getRecent(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        if (!"run".equals(action)) {
            throw new IllegalStateException("Unsupported action: " + action);
        }
        speedtestService.runTest(integration);
    }

    @Override
    public void testConnection(Integration integration) {
        speedtestService.testConnection(integration);
    }
}
