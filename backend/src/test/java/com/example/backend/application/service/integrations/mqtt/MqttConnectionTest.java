package com.example.backend.application.service.integrations.mqtt;

import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.mqtt.MqttConnection.Message;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayOutputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Talks to a tiny fake broker that answers the way Mosquitto 2 does. */
class MqttConnectionTest {

    /** Reads one packet and returns its first byte, followed by the body. */
    private static byte[] readPacket(DataInputStream in) throws IOException {
        int first = in.readUnsignedByte();
        int length = 0;
        int multiplier = 1;
        int digit;
        do {
            digit = in.readUnsignedByte();
            length += (digit & 0x7f) * multiplier;
            multiplier *= 128;
        } while ((digit & 0x80) != 0);
        byte[] packet = new byte[length + 1];
        packet[0] = (byte) first;
        in.readFully(packet, 1, length);
        return packet;
    }

    private static byte[] publish(String topic, String payload, boolean retained) {
        byte[] topicBytes = topic.getBytes(StandardCharsets.UTF_8);
        byte[] payloadBytes = payload.getBytes(StandardCharsets.UTF_8);
        ByteArrayOutputStream packet = new ByteArrayOutputStream();
        packet.write(retained ? 0x31 : 0x30);
        int length = 2 + topicBytes.length + payloadBytes.length;
        do {
            int digit = length % 128;
            length /= 128;
            packet.write(length > 0 ? digit | 0x80 : digit);
        } while (length > 0);
        packet.write(topicBytes.length >> 8);
        packet.write(topicBytes.length & 0xff);
        packet.writeBytes(topicBytes);
        packet.writeBytes(payloadBytes);
        return packet.toByteArray();
    }

    /** Starts a broker that answers CONNECT with {@code code} and then sends the given packets. Returns what it received. */
    private static CompletableFuture<List<byte[]>> broker(ServerSocket server, int code, byte[]... after) {
        return CompletableFuture.supplyAsync(() -> {
            try (Socket socket = server.accept()) {
                DataInputStream in = new DataInputStream(socket.getInputStream());
                OutputStream out = socket.getOutputStream();
                byte[] connect = readPacket(in);
                out.write(new byte[]{0x20, 2, 0, (byte) code});
                out.flush();
                if (code != 0) return List.of(connect);
                byte[] subscribe = readPacket(in);
                out.write(new byte[]{(byte) 0x90, 4, 0, 1, 0, 0});
                for (byte[] packet : after) out.write(packet);
                out.flush();
                byte[] disconnect = readPacket(in);
                return List.of(connect, subscribe, disconnect);
            } catch (IOException e) {
                throw new RuntimeException(e);
            }
        });
    }

    @Test
    void logsInSubscribesAndCollectsRetainedMessages() throws Exception {
        try (ServerSocket server = new ServerSocket(0)) {
            CompletableFuture<List<byte[]>> received = broker(server, 0,
                    publish("$SYS/broker/version", "mosquitto version 2.0.22", true),
                    publish("frigate/available", "online", true),
                    publish("sensors/live", "21.5", false));
            List<Message> messages;
            try (MqttConnection connection = new MqttConnection("127.0.0.1", server.getLocalPort(), null)) {
                connection.connect("homelabui-test", "homelabui", "secret");
                connection.subscribe(List.of("$SYS/#", "#"));
                messages = connection.collect(300, 3000, 100);
            }

            assertThat(messages).extracting(Message::topic).containsExactly("$SYS/broker/version", "frigate/available", "sensors/live");
            assertThat(messages).extracting(Message::retained).containsExactly(true, true, false);
            assertThat(messages.get(1).text()).isEqualTo("online");

            List<byte[]> packets = received.get(5, TimeUnit.SECONDS);
            String connect = new String(packets.get(0), StandardCharsets.UTF_8);
            assertThat(packets.get(0)[0]).isEqualTo((byte) 0x10);
            assertThat(connect).contains("MQTT").contains("homelabui-test").contains("homelabui").contains("secret");
            assertThat(packets.get(1)[0]).isEqualTo((byte) 0x82);
            assertThat(new String(packets.get(1), StandardCharsets.UTF_8)).contains("$SYS/#").contains("#");
            assertThat(packets.get(2)[0]).isEqualTo((byte) 0xE0);
        }
    }

    @Test
    void aRejectedLoginIsAnAuthError() throws Exception {
        try (ServerSocket server = new ServerSocket(0)) {
            broker(server, 5);
            try (MqttConnection connection = new MqttConnection("127.0.0.1", server.getLocalPort(), null)) {
                assertThatThrownBy(() -> connection.connect("homelabui-test", "homelabui", "wrong"))
                        .isInstanceOfSatisfying(IntegrationCallException.class, e -> assertThat(e.getReason()).isEqualTo(IntegrationCallException.Reason.AUTH));
            }
        }
    }

    @Test
    void keepsOnlyTheStartOfALargePayload() {
        byte[] packet = publish("camera/snapshot", "x".repeat(2000), true);
        Message message = MqttConnection.publish(packet[0] & 0xff, java.util.Arrays.copyOfRange(packet, 3, packet.length));

        assertThat(message.size()).isEqualTo(2000);
        assertThat(message.payload()).hasSize(MqttConnection.MAX_PAYLOAD_KEPT);
    }
}
