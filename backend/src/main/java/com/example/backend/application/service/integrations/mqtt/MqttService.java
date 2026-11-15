package com.example.backend.application.service.integrations.mqtt;

import com.example.backend.application.dto.integrations.mqtt.MqttDtos.Device;
import com.example.backend.application.dto.integrations.mqtt.MqttDtos.Overview;
import com.example.backend.application.dto.integrations.mqtt.MqttDtos.Topic;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.integrations.mqtt.MqttConnection.Message;
import com.example.backend.domain.integrations.integration.Integration;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.nio.ByteBuffer;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * An MQTT broker (Mosquitto, EMQX and others), read over MQTT itself. The integration connects for about two seconds,
 * subscribes to {@code $SYS/#} and {@code #}, and keeps what the broker sends: its own statistics, and the retained
 * message of every topic. It never publishes.
 * <p>
 * Devices report whether they are online on availability topics ({@code .../availability}, {@code .../status},
 * {@code .../LWT}...) with a retained message, usually set as the last will, so an offline device shows up here even
 * though it is gone. The address is {@code mqtt://host:1883} or {@code mqtts://host:8883}.
 */
@Service
public class MqttService {
    private static final long SNAPSHOT_MILLIS = 15_000;
    private static final int MAX_MESSAGES = 5000;
    private static final int MAX_TOPICS = 300;
    private static final int PREVIEW = 120;
    private static final Set<String> AVAILABILITY = Set.of("availability", "available", "status", "lwt", "connected", "online", "state");
    // Only words that mean availability; "1"/"0" or "on"/"off" on a status topic are usually something else.
    private static final Set<String> ONLINE = Set.of("online", "connected", "true");
    private static final Set<String> OFFLINE = Set.of("offline", "disconnected", "false");
    private static final Pattern JSON_STATE = Pattern.compile("\"(?:state|status)\"\\s*:\\s*\"(\\w+)\"");
    private static final Pattern NUMBER = Pattern.compile("^-?\\d+(?:\\.\\d+)?");

    private final IntegrationHttpClientFactory httpClients;
    private final Function<Integration, List<Message>> read;
    private final Map<UUID, Snapshot> snapshots = new ConcurrentHashMap<>();

    private record Snapshot(long at, List<Message> messages) {
    }

    @Autowired
    public MqttService(IntegrationHttpClientFactory httpClients) {
        this.httpClients = httpClients;
        this.read = this::readBroker;
    }

    MqttService(Function<Integration, List<Message>> read) {
        this.httpClients = null;
        this.read = read;
    }

    /** Host, port and whether to use TLS, from mqtt://host[:port] or mqtts://host[:port]. */
    static Object[] address(String url) {
        String value = url == null ? "" : url.trim();
        if (!value.contains("://")) value = "mqtt://" + value;
        URI uri;
        try {
            uri = URI.create(value);
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("The address must look like mqtt://192.168.1.10:1883 or mqtts://broker.lan:8883.");
        }
        String scheme = Objects.toString(uri.getScheme(), "").toLowerCase(Locale.ROOT);
        boolean tls = scheme.equals("mqtts") || scheme.equals("ssl");
        if (!tls && !scheme.equals("mqtt") && !scheme.equals("tcp") || uri.getHost() == null) {
            throw new IllegalStateException("The address must look like mqtt://192.168.1.10:1883 or mqtts://broker.lan:8883.");
        }
        int port = uri.getPort() > 0 ? uri.getPort() : tls ? MqttConnection.DEFAULT_TLS_PORT : MqttConnection.DEFAULT_PORT;
        return new Object[]{uri.getHost(), port, tls};
    }

    private List<Message> readBroker(Integration integration) {
        Object[] address = address(integration.getUrl());
        String username = httpClients.getCredential(integration, "username");
        String password = httpClients.getCredential(integration, "password");
        try (MqttConnection connection = new MqttConnection((String) address[0], (Integer) address[1],
                (Boolean) address[2] ? httpClients.sslContext(integration).getSocketFactory() : null)) {
            connection.connect("homelabui-" + UUID.randomUUID().toString().substring(0, 8), username, password);
            connection.subscribe(List.of("$SYS/#", "#"));
            return connection.collect(1200, 4000, MAX_MESSAGES);
        }
    }

    /** One short session serves all widgets of the integration for a few seconds. */
    private List<Message> messages(Integration integration) {
        UUID id = integration.getId();
        long now = System.currentTimeMillis();
        Snapshot cached = id == null ? null : snapshots.get(id);
        if (cached != null && now - cached.at() < SNAPSHOT_MILLIS) return cached.messages();
        List<Message> messages = read.apply(integration);
        if (id != null) snapshots.put(id, new Snapshot(now, messages));
        return messages;
    }

    public void testConnection(Integration integration) {
        read.apply(integration);
    }

    public Overview getOverview(Integration integration) {
        return toOverview(messages(integration));
    }

    public List<Topic> getTopics(Integration integration) {
        return toTopics(messages(integration));
    }

    public List<Device> getDevices(Integration integration) {
        return toDevices(messages(integration));
    }

    static Overview toOverview(List<Message> messages) {
        Map<String, String> sys = new HashMap<>();
        messages.stream().filter(message -> message.topic().startsWith("$SYS/")).forEach(message -> sys.put(message.topic(), message.text().trim()));
        List<Device> devices = toDevices(messages);
        return new Overview(sys.get("$SYS/broker/version"), whole(sys.get("$SYS/broker/uptime")),
                whole(sys.get("$SYS/broker/clients/connected")), whole(sys.get("$SYS/broker/clients/total")),
                whole(sys.get("$SYS/broker/subscriptions/count")), whole(sys.get("$SYS/broker/retained messages/count")),
                decimal(sys.get("$SYS/broker/load/messages/received/1min")), decimal(sys.get("$SYS/broker/load/messages/sent/1min")),
                whole(sys.get("$SYS/broker/bytes/received")), whole(sys.get("$SYS/broker/bytes/sent")),
                (int) messages.stream().filter(message -> !message.topic().startsWith("$")).map(Message::topic).distinct().count(),
                devices.size(), (int) devices.stream().filter(device -> !device.online()).count());
    }

    /** Retained messages only: a topic that merely passed by during the session says little. */
    static List<Topic> toTopics(List<Message> messages) {
        Map<String, Message> latest = new TreeMap<>();
        messages.stream().filter(message -> message.retained() && !message.topic().startsWith("$")).forEach(message -> latest.put(message.topic(), message));
        return latest.values().stream().limit(MAX_TOPICS)
                .map(message -> new Topic(message.topic(), preview(message), message.size()))
                .toList();
    }

    /** Availability topics with a clear online or offline value, offline first. */
    static List<Device> toDevices(List<Message> messages) {
        Map<String, Device> devices = new TreeMap<>();
        for (Message message : messages) {
            if (!message.retained() || message.topic().startsWith("$")) continue;
            String[] parts = message.topic().split("/");
            if (parts.length < 2 || !AVAILABILITY.contains(parts[parts.length - 1].toLowerCase(Locale.ROOT))) continue;
            String value = message.text().trim();
            Matcher json = JSON_STATE.matcher(value);
            if (value.startsWith("{") && json.find()) value = json.group(1);
            String state = value.toLowerCase(Locale.ROOT);
            // "state" is also a light's ON/OFF, so it counts only with the online/offline words.
            boolean strictTopic = parts[parts.length - 1].equalsIgnoreCase("state");
            boolean online = strictTopic ? state.equals("online") : ONLINE.contains(state);
            boolean offline = strictTopic ? state.equals("offline") : OFFLINE.contains(state);
            if (!online && !offline) continue;
            String name = String.join("/", Arrays.copyOf(parts, parts.length - 1));
            devices.put(message.topic(), new Device(name, message.topic(), online, value));
        }
        return devices.values().stream().sorted(Comparator.comparing(Device::online).thenComparing(Device::name)).toList();
    }

    /** The start of a text payload; null when it is binary. */
    static String preview(Message message) {
        String text;
        try {
            text = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(message.payload())).toString();
        } catch (CharacterCodingException e) {
            // Cut in the middle of a character, or binary.
            if (message.size() > message.payload().length) {
                text = new String(message.payload(), StandardCharsets.UTF_8);
            } else {
                return null;
            }
        }
        if (text.chars().anyMatch(c -> c < 0x20 && c != '\n' && c != '\r' && c != '\t')) return null;
        text = text.replaceAll("\\s+", " ").trim();
        return text.length() > PREVIEW ? text.substring(0, PREVIEW) + "…" : text;
    }

    /** Mosquitto writes "1234 seconds" for its uptime and plain numbers elsewhere. */
    private static Long whole(String value) {
        if (value == null) return null;
        Matcher number = NUMBER.matcher(value);
        return number.find() ? (long) Double.parseDouble(number.group()) : null;
    }

    private static Double decimal(String value) {
        if (value == null) return null;
        Matcher number = NUMBER.matcher(value);
        return number.find() ? Math.round(Double.parseDouble(number.group()) * 10) / 10.0 : null;
    }
}
