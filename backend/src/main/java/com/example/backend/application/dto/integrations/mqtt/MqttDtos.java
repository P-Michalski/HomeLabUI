package com.example.backend.application.dto.integrations.mqtt;

/** Response shapes for the MQTT broker widgets. Numbers the broker does not publish are null. */
public final class MqttDtos {
    private MqttDtos() {
    }

    /** From the broker's $SYS topics (Mosquitto, and in part other brokers), plus what the integration saw itself. */
    public record Overview(String broker, Long uptimeSeconds, Long clientsConnected, Long clientsTotal, Long subscriptions,
                           Long retainedMessages, Double receivedPerMinute, Double sentPerMinute, Long bytesReceived, Long bytesSent,
                           int topics, int devices, int devicesOffline) {
    }

    /** A topic with a retained message. {@code preview} is the start of a text payload, or null for binary data. */
    public record Topic(String topic, String preview, int bytes) {
    }

    /** Something that reports whether it is online on an availability topic, the way Home Assistant discovery expects. */
    public record Device(String name, String topic, boolean online, String payload) {
    }
}
