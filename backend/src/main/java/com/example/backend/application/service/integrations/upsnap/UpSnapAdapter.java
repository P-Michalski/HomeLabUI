package com.example.backend.application.service.integrations.upsnap;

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

@Component
@RequiredArgsConstructor
public class UpSnapAdapter implements IntegrationAdapter {
    private final UpSnapService upSnapService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.UPSNAP;
    }

    private static String chosenDevice(DashboardWidget widget) {
        Object device = widget.getSettings() == null ? null : widget.getSettings().get("target");
        if (device == null || device.toString().isBlank()) {
            throw new IllegalStateException("Choose what this widget should show in its settings.");
        }
        return device.toString();
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case UPSNAP_OVERVIEW -> upSnapService.getOverview(integration);
            case UPSNAP_DEVICES -> upSnapService.getDevices(integration);
            case UPSNAP_DEVICE -> upSnapService.getDevice(integration, chosenDevice(widget));
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        // The single device widget acts on its own device, whatever the request says.
        String deviceId = widget.getType() == WidgetType.UPSNAP_DEVICE ? chosenDevice(widget)
                : params == null || params.get("deviceId") == null ? null : String.valueOf(params.get("deviceId"));
        upSnapService.runAction(integration, action, deviceId);
    }

    @Override
    public List<WidgetOptionDto> getWidgetOptions(DashboardWidget widget, Integration integration) {
        return widget.getType() == WidgetType.UPSNAP_DEVICE ? upSnapService.getDeviceOptions(integration) : List.of();
    }

    @Override
    public void testConnection(Integration integration) {
        upSnapService.testConnection(integration);
    }

    @Override
    public Topology topology(Integration integration) {
        return upSnapService.getTopology(integration);
    }
}
