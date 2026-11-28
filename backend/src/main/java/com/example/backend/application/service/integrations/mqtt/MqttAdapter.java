package com.example.backend.application.service.integrations.mqtt;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class MqttAdapter implements IntegrationAdapter {
    private final MqttService mqttService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.MQTT;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case MQTT_OVERVIEW -> mqttService.getOverview(integration);
            case MQTT_DEVICES -> mqttService.getDevices(integration);
            case MQTT_TOPICS -> mqttService.getTopics(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("MQTT widgets have no actions: the integration never publishes.");
    }

    @Override
    public void testConnection(Integration integration) {
        mqttService.testConnection(integration);
    }
}
