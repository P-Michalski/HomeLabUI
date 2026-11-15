package com.example.backend.application.service.integrations.truenas;

import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.WidgetType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;

@Component
@RequiredArgsConstructor
public class TrueNasAdapter implements IntegrationAdapter {
    private final TrueNasService trueNasService;

    private static String setting(DashboardWidget widget, String key) {
        Object value = widget.getSettings() == null ? null : widget.getSettings().get(key);
        return value == null ? null : value.toString();
    }

    private static String chosenPool(DashboardWidget widget) {
        String pool = setting(widget, "target");
        if (pool == null || pool.isBlank()) {
            throw new IllegalStateException("Choose what this widget should show in its settings.");
        }
        return pool;
    }

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.TRUENAS;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case TRUENAS_SYSTEM -> trueNasService.getSystemInfo(integration);
            case TRUENAS_LIVE -> trueNasService.getLiveStats(integration);
            case TRUENAS_HISTORY -> trueNasService.getHistory(integration, setting(widget, "period"));
            case TRUENAS_POOLS -> trueNasService.getPools(integration);
            case TRUENAS_POOL_DETAILS -> trueNasService.getPoolDetails(integration, chosenPool(widget));
            case TRUENAS_DATASETS -> trueNasService.getDatasets(integration);
            case TRUENAS_DISKS -> trueNasService.getDisks(integration);
            case TRUENAS_DISK_HEALTH -> trueNasService.getDiskHealth(integration);
            case TRUENAS_ALERTS -> trueNasService.getAlerts(integration);
            case TRUENAS_SERVICES -> trueNasService.getServices(integration);
            case TRUENAS_SHARES -> trueNasService.getShares(integration);
            case TRUENAS_APPS -> trueNasService.getApps(integration);
            case TRUENAS_GUESTS -> trueNasService.getGuests(integration);
            case TRUENAS_DATA_PROTECTION -> trueNasService.getProtectionTasks(integration);
            case TRUENAS_NETWORK -> trueNasService.getNetwork(integration);
            case TRUENAS_UPDATES -> trueNasService.getUpdateStatus(integration);
            case TRUENAS_JOBS -> trueNasService.getJobs(integration);
            case TRUENAS_BOOT_ENVIRONMENTS -> trueNasService.getBootEnvironments(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        if (!"upgrade-app".equals(action) || params == null) {
            throw new IllegalStateException("Unsupported action: " + action);
        }
        trueNasService.upgradeApp(integration, String.valueOf(params.get("name")));
    }

    @Override
    public List<WidgetOptionDto> getWidgetOptions(DashboardWidget widget, Integration integration) {
        return widget.getType() == WidgetType.TRUENAS_POOL_DETAILS ? trueNasService.getPoolOptions(integration) : List.of();
    }

    @Override
    public void testConnection(Integration integration) {
        trueNasService.testConnection(integration);
    }
}
