package com.example.backend.application.service.integrations.mqtt;

import com.example.backend.application.dto.integrations.mqtt.MqttDtos.Device;
import com.example.backend.application.dto.integrations.mqtt.MqttDtos.Overview;
import com.example.backend.application.dto.integrations.mqtt.MqttDtos.Topic;
import com.example.backend.application.service.integrations.mqtt.MqttConnection.Message;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** $SYS values as Mosquitto 2.0 publishes them; availability topics as Frigate, Zigbee2MQTT and Tasmota write them. */
class MqttServiceTest {
    private static Message retained(String topic, String payload) {
        byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
        return new Message(topic, bytes, bytes.length, true);
    }

    private static final List<Message> BROKER = List.of(
            retained("$SYS/broker/version", "mosquitto version 2.0.22"),
            retained("$SYS/broker/uptime", "5023 seconds"),
            retained("$SYS/broker/clients/connected", "3"),
            retained("$SYS/broker/clients/total", "4"),
            retained("$SYS/broker/subscriptions/count", "12"),
            retained("$SYS/broker/retained messages/count", "41"),
            retained("$SYS/broker/load/messages/received/1min", "18.27"),
            retained("frigate/available", "online"),
            retained("zigbee2mqtt/kitchen_plug/availability", "{\"state\":\"offline\"}"),
            retained("tele/sonoff/LWT", "Offline"),
            retained("zigbee2mqtt/hall_light/state", "ON"),
            retained("home/status", "1"),
            new Message("sensors/live", "21.5".getBytes(StandardCharsets.UTF_8), 4, false));

    @Test
    void readsTheBrokerStatisticsFromSys() {
        Overview overview = MqttService.toOverview(BROKER);

        assertThat(overview.broker()).isEqualTo("mosquitto version 2.0.22");
        assertThat(overview.uptimeSeconds()).isEqualTo(5023);
        assertThat(overview.clientsConnected()).isEqualTo(3);
        assertThat(overview.retainedMessages()).isEqualTo(41);
        assertThat(overview.receivedPerMinute()).isEqualTo(18.3);
        assertThat(overview.sentPerMinute()).isNull();
        assertThat(overview.topics()).isEqualTo(6);
        assertThat(overview.devices()).isEqualTo(3);
        assertThat(overview.devicesOffline()).isEqualTo(2);
    }

    @Test
    void findsDevicesOnlyOnAvailabilityTopicsWithAClearValue() {
        List<Device> devices = MqttService.toDevices(BROKER);

        // A light's ON on a state topic and a "1" on a status topic are not availability.
        assertThat(devices).extracting(Device::name).containsExactly("tele/sonoff", "zigbee2mqtt/kitchen_plug", "frigate");
        assertThat(devices).extracting(Device::online).containsExactly(false, false, true);
        assertThat(devices.get(1).payload()).isEqualTo("offline");
    }

    @Test
    void listsRetainedTopicsOnlyAndHidesBinaryPayloads() {
        List<Message> messages = List.of(retained("b/text", "  hello\n  world "), new Message("a/binary", new byte[]{(byte) 0xff, 0, 1}, 3, true),
                new Message("c/live", "x".getBytes(StandardCharsets.UTF_8), 1, false));

        List<Topic> topics = MqttService.toTopics(messages);

        assertThat(topics).extracting(Topic::topic).containsExactly("a/binary", "b/text");
        assertThat(topics.get(0).preview()).isNull();
        assertThat(topics.get(1).preview()).isEqualTo("hello world");
    }

    @Test
    void readsTheAddress() {
        assertThat(MqttService.address("mqtt://192.168.1.166")).containsExactly("192.168.1.166", 1883, false);
        assertThat(MqttService.address("mqtts://broker.lan")).containsExactly("broker.lan", 8883, true);
        assertThat(MqttService.address("broker.lan:1884")).containsExactly("broker.lan", 1884, false);
        assertThatThrownBy(() -> MqttService.address("http://broker.lan")).hasMessageContaining("mqtt://");
    }

    @Test
    void oneSessionServesEveryWidgetForAWhile() {
        int[] sessions = {0};
        MqttService service = new MqttService(integration -> {
            sessions[0]++;
            return BROKER;
        });
        com.example.backend.domain.integrations.integration.Integration integration = new com.example.backend.domain.integrations.integration.Integration();
        integration.setId(java.util.UUID.randomUUID());

        service.getOverview(integration);
        service.getDevices(integration);
        service.getTopics(integration);

        assertThat(sessions[0]).isEqualTo(1);
    }
}
