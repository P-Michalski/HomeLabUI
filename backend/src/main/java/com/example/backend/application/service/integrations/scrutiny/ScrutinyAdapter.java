package com.example.backend.application.service.integrations.scrutiny;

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
public class ScrutinyAdapter implements IntegrationAdapter {
    private final ScrutinyService scrutinyService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.SCRUTINY;
    }

    private static String chosenDisk(DashboardWidget widget) {
        Object disk = widget.getSettings() == null ? null : widget.getSettings().get("target");
        if (disk == null || disk.toString().isBlank()) {
            throw new IllegalStateException("Choose what this widget should show in its settings.");
        }
        return disk.toString();
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case SCRUTINY_OVERVIEW -> scrutinyService.getOverview(integration);
            case SCRUTINY_DISKS -> scrutinyService.getDisks(integration);
            case SCRUTINY_DISK_DETAILS -> scrutinyService.getDetails(integration, chosenDisk(widget));
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public List<WidgetOptionDto> getWidgetOptions(DashboardWidget widget, Integration integration) {
        return widget.getType() == WidgetType.SCRUTINY_DISK_DETAILS ? scrutinyService.getDiskOptions(integration) : List.of();
    }

    @Override
    public void testConnection(Integration integration) {
        scrutinyService.testConnection(integration);
    }
}
