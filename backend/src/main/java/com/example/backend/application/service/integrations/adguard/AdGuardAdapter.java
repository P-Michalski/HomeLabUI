package com.example.backend.application.service.integrations.adguard;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class AdGuardAdapter implements IntegrationAdapter {
    private final AdGuardService adGuardService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.ADGUARD_HOME;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case ADGUARD_STATUS, ADGUARD_PROTECTION -> adGuardService.getStatus(integration);
            case ADGUARD_STATS -> adGuardService.getStats(integration);
            case ADGUARD_TOP_CLIENTS -> adGuardService.getTopClients(integration);
            case ADGUARD_UPDATER -> adGuardService.checkUpdates(integration);
            case ADGUARD_TOP_BLOCKED_DOMAINS -> adGuardService.getTopEntries(integration, "top_blocked_domains");
            case ADGUARD_TOP_QUERIED_DOMAINS -> adGuardService.getTopEntries(integration, "top_queried_domains");
            case ADGUARD_TOP_UPSTREAMS -> adGuardService.getTopEntries(integration, "top_upstreams_responses");
            case ADGUARD_AVG_RESPONSE_TIME -> adGuardService.getResponseTimes(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(
            DashboardWidget widget,
            Integration integration,
            String action,
            Map<String, Object> params) {

        if ("TOGGLE_PROTECTION".equals(action)) {
            boolean enable = Boolean.parseBoolean(params.getOrDefault("enable", "false").toString());
            long durationMs = Long.parseLong(params.getOrDefault("durationMs", "0").toString());
            if (durationMs < 0) {
                throw new IllegalArgumentException("durationMs must not be negative");
            }
            adGuardService.toggleProtection(integration, enable, durationMs);
        } else if ("UPDATE_SYSTEM".equals(action)) {
            // Dodajemy obsługę przycisku update
            adGuardService.executeUpdate(integration);
        } else if ("CHECK_UPDATES".equals(action)) {
            adGuardService.recheckUpdates(integration);
        } else {
            throw new UnsupportedOperationException("Unsupported action: " + action);
        }
    }

    @Override
    public void testConnection(Integration integration) {
        adGuardService.getStatus(integration);
    }
}
