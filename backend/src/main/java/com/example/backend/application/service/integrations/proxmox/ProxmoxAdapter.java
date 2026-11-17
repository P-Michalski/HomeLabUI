package com.example.backend.application.service.integrations.proxmox;

import com.example.backend.application.service.map.Topology;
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
import java.util.Set;

@Component
@RequiredArgsConstructor
public class ProxmoxAdapter implements IntegrationAdapter {
    private static final Set<WidgetType> NODE_WIDGETS = Set.of(
            WidgetType.PROXMOX_NODE_STATS, WidgetType.PROXMOX_NODE_DISKS,
            WidgetType.PROXMOX_NODE_SERVICES, WidgetType.PROXMOX_NODE_NETWORK
    );
    private static final Set<WidgetType> GUEST_WIDGETS = Set.of(
            WidgetType.PROXMOX_GUEST_STATS, WidgetType.PROXMOX_GUEST_SNAPSHOTS, WidgetType.PROXMOX_GUEST_CONFIG
    );

    private final ProxmoxService proxmoxService;
    private final ProxmoxDetailService detailService;

    private static String target(DashboardWidget widget) {
        return requireTarget(widget.getSettings());
    }

    /** Widgets saved before several nodes could be chosen only have the single "target" value. */
    static List<String> nodeTargets(Map<String, Object> settings) {
        if (settings != null && settings.get("targets") instanceof List<?> targets && !targets.isEmpty()) {
            return targets.stream().map(String::valueOf).distinct().toList();
        }
        return List.of(requireTarget(settings));
    }

    private static String requireTarget(Map<String, Object> settings) {
        Object target = settings == null ? null : settings.get("target");
        if (target == null || target.toString().isBlank()) {
            throw new IllegalStateException("Choose what this widget should show in its settings.");
        }
        return target.toString();
    }

    private static long guestId(DashboardWidget widget) {
        try {
            return Long.parseLong(target(widget));
        } catch (NumberFormatException e) {
            throw new IllegalStateException("Invalid virtual machine ID.");
        }
    }

    private static String period(DashboardWidget widget) {
        Object period = widget.getSettings() == null ? null : widget.getSettings().get("period");
        return period == null ? "hour" : period.toString();
    }

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.PROXMOX;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case PROXMOX_OVERVIEW -> proxmoxService.getClusterOverview(integration);
            case PROXMOX_NODES -> proxmoxService.getNodes(integration);
            case PROXMOX_GUESTS -> proxmoxService.getGuests(integration);
            case PROXMOX_STORAGE -> proxmoxService.getStorage(integration);
            case PROXMOX_TASKS -> proxmoxService.getTasks(integration);
            case PROXMOX_NODE_DETAILS -> proxmoxService.getNodeDetails(integration);
            case PROXMOX_NODE_STATS -> detailService.getNodeStats(integration, target(widget), period(widget));
            case PROXMOX_GUEST_STATS -> detailService.getGuestStats(integration, guestId(widget), period(widget));
            case PROXMOX_NODE_DISKS -> detailService.getDisks(integration, nodeTargets(widget.getSettings()));
            case PROXMOX_NODE_SERVICES -> detailService.getServices(integration, nodeTargets(widget.getSettings()));
            case PROXMOX_NODE_NETWORK -> detailService.getNetwork(integration, nodeTargets(widget.getSettings()));
            case PROXMOX_GUEST_SNAPSHOTS -> detailService.getSnapshots(integration, guestId(widget));
            case PROXMOX_GUEST_CONFIG -> detailService.getGuestConfig(integration, guestId(widget));
            case PROXMOX_TOP_GUESTS -> proxmoxService.getGuests(integration);
            case PROXMOX_UPDATES -> detailService.getUpdates(integration);
            case PROXMOX_CLUSTER_LOG -> detailService.getClusterLog(integration);
            case PROXMOX_BACKUPS -> detailService.getBackups(integration);
            case PROXMOX_ZFS -> detailService.getZfsPools(integration);
            case PROXMOX_HA -> detailService.getHaStatus(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(
            DashboardWidget widget,
            Integration integration,
            String action,
            Map<String, Object> params) {
        if (widget.getType() != WidgetType.PROXMOX_GUESTS || !"GUEST_POWER".equals(action) || params == null) {
            throw new IllegalStateException("Unsupported action: " + action);
        }

        try {
            long vmid = Long.parseLong(String.valueOf(params.get("vmid")));
            proxmoxService.powerGuest(integration, vmid, String.valueOf(params.get("command")));
        } catch (NumberFormatException e) {
            throw new IllegalStateException("Invalid virtual machine ID.");
        }
    }

    @Override
    public List<WidgetOptionDto> getWidgetOptions(DashboardWidget widget, Integration integration) {
        if (NODE_WIDGETS.contains(widget.getType())) {
            return detailService.getNodeOptions(integration);
        }
        return GUEST_WIDGETS.contains(widget.getType()) ? detailService.getGuestOptions(integration) : List.of();
    }

    @Override
    public void testConnection(Integration integration) {
        proxmoxService.testConnection(integration);
    }

    @Override
    public Topology topology(Integration integration) {
        return proxmoxService.getTopology(integration);
    }
}
