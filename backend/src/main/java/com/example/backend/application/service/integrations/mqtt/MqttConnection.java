package com.example.backend.application.service.integrations.mqtt;

import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationCallException.Reason;

import javax.net.ssl.SSLSocketFactory;
import java.io.*;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.SocketTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * A short, read-only MQTT 3.1.1 session: connect, subscribe to some topic filters with QoS 0, collect what the
 * broker sends for a moment, and disconnect. Only the packets needed for that are written (CONNECT, SUBSCRIBE,
 * PINGREQ is not needed for a session this short, DISCONNECT); the integration never publishes.
 * <p>
 * Everything read is capped: packet size, payload kept per message, and the number of messages, so a busy broker
 * cannot fill the memory.
 */
final class MqttConnection implements AutoCloseable {
    static final int DEFAULT_PORT = 1883;
    static final int DEFAULT_TLS_PORT = 8883;
    private static final int CONNECT_TIMEOUT_MILLIS = 8000;
    private static final int MAX_PACKET = 256 * 1024;
    static final int MAX_PAYLOAD_KEPT = 512;
    private static final String SERVICE = "The MQTT broker";

    /** One received message. {@code payload} holds at most MAX_PAYLOAD_KEPT bytes; {@code size} is the real size. */
    record Message(String topic, byte[] payload, int size, boolean retained) {
        String text() {
            return new String(payload, StandardCharsets.UTF_8);
        }
    }

    private final Socket socket;
    private final DataInputStream in;
    private final OutputStream out;

    MqttConnection(String host, int port, SSLSocketFactory tls) {
        try {
            Socket plain = new Socket();
            plain.connect(new InetSocketAddress(host, port), CONNECT_TIMEOUT_MILLIS);
            socket = tls == null ? plain : tls.createSocket(plain, host, port, true);
            socket.setSoTimeout(CONNECT_TIMEOUT_MILLIS);
            in = new DataInputStream(new BufferedInputStream(socket.getInputStream()));
            out = new BufferedOutputStream(socket.getOutputStream());
        } catch (javax.net.ssl.SSLException e) {
            throw new IntegrationCallException("The TLS connection to the MQTT broker failed (" + e.getMessage() + "). A self-signed certificate "
                    + "needs Ignore TLS errors.", Reason.UNREACHABLE);
        } catch (IOException e) {
            throw new IntegrationCallException("Cannot reach the MQTT broker at " + host + ":" + port + ".", Reason.UNREACHABLE);
        }
    }

    /** Sends CONNECT with a clean session and waits for CONNACK. A null username sends no login. */
    void connect(String clientId, String username, String password) {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        writeString(body, "MQTT");
        body.write(4); // protocol level 3.1.1
        int flags = 0x02; // clean session
        boolean login = username != null && !username.isEmpty();
        if (login) flags |= 0x80;
        if (login && password != null) flags |= 0x40;
        body.write(flags);
        body.write(0);
        body.write(30); // keep alive, seconds
        writeString(body, clientId);
        if (login) writeString(body, username);
        if (login && password != null) writeString(body, password);
        send(0x10, body.toByteArray());

        int[] header = new int[1];
        byte[] answer;
        try {
            answer = read(header);
        } catch (Quiet e) {
            throw new IntegrationCallException(SERVICE + " did not answer. Is this the MQTT port (usually 1883, or 8883 with TLS)?", Reason.UNREACHABLE);
        }
        if ((header[0] >> 4) != 2 || answer.length < 2) throw unexpected();
        switch (answer[1]) {
            case 0 -> {
            }
            case 4, 5 -> throw new IntegrationCallException("The MQTT broker rejected the login details.", Reason.AUTH);
            case 1 -> throw new IntegrationCallException("The MQTT broker does not speak MQTT 3.1.1.", Reason.BAD_RESPONSE);
            default -> throw new IntegrationCallException("The MQTT broker refused the connection (code " + answer[1] + ").", Reason.SERVER_ERROR);
        }
    }

    /** Subscribes to the filters with QoS 0. The SUBACK is read together with the messages in {@link #collect}. */
    void subscribe(List<String> filters) {
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        body.write(0);
        body.write(1); // packet identifier
        for (String filter : filters) {
            writeString(body, filter);
            body.write(0);
        }
        send(0x82, body.toByteArray());
    }

    /**
     * Collects messages until nothing arrives for {@code quietMillis}, {@code totalMillis} pass, or {@code maxMessages}
     * have arrived. Retained messages come right after subscribing, so a short quiet time is enough to see them all.
     */
    List<Message> collect(int quietMillis, int totalMillis, int maxMessages) {
        List<Message> messages = new ArrayList<>();
        long end = System.currentTimeMillis() + totalMillis;
        try {
            while (messages.size() < maxMessages) {
                long left = end - System.currentTimeMillis();
                if (left <= 0) break;
                socket.setSoTimeout((int) Math.max(1, Math.min(quietMillis, left)));
                int[] header = new int[1];
                byte[] packet;
                try {
                    packet = read(header);
                } catch (Quiet e) {
                    break;
                }
                int type = header[0] >> 4;
                if (type == 9 && packet.length >= 3 && (packet[2] & 0x80) != 0) {
                    throw new IntegrationCallException("The MQTT broker does not allow this account to subscribe to the topics.", Reason.FORBIDDEN);
                }
                if (type == 3) messages.add(publish(header[0], packet));
            }
        } catch (IOException e) {
            throw new IntegrationCallException("The MQTT broker closed the connection.", Reason.UNREACHABLE);
        }
        return messages;
    }

    /** A PUBLISH: topic, then a packet identifier when QoS > 0, then the payload. */
    static Message publish(int first, byte[] packet) {
        if (packet.length < 2) throw unexpected();
        int topicLength = ((packet[0] & 0xff) << 8) | (packet[1] & 0xff);
        int start = 2 + topicLength + (((first >> 1) & 0x03) > 0 ? 2 : 0);
        if (start > packet.length) throw unexpected();
        String topic = new String(packet, 2, topicLength, StandardCharsets.UTF_8);
        int size = packet.length - start;
        byte[] payload = Arrays.copyOfRange(packet, start, start + Math.min(size, MAX_PAYLOAD_KEPT));
        return new Message(topic, payload, size, (first & 0x01) != 0);
    }

    private static final class Quiet extends RuntimeException {
        Quiet() {
            super(null, null, false, false);
        }
    }

    /** Reads one packet: the first byte goes to {@code header[0]}, the rest is returned. */
    private byte[] read(int[] header) {
        try {
            int first = in.read();
            if (first < 0) throw new IntegrationCallException("The MQTT broker closed the connection.", Reason.UNREACHABLE);
            header[0] = first;
            int length = 0;
            int multiplier = 1;
            for (int i = 0; ; i++) {
                int digit = in.readUnsignedByte();
                length += (digit & 0x7f) * multiplier;
                if ((digit & 0x80) == 0) break;
                multiplier *= 128;
                if (i == 3) throw unexpected();
            }
            if (length > MAX_PACKET) {
                // Too big to keep: skip it, it is never needed.
                in.skipNBytes(length);
                return new byte[0];
            }
            byte[] packet = new byte[length];
            in.readFully(packet);
            return packet;
        } catch (SocketTimeoutException e) {
            throw new Quiet();
        } catch (EOFException e) {
            throw new IntegrationCallException("The MQTT broker closed the connection.", Reason.UNREACHABLE);
        } catch (IOException e) {
            throw new IntegrationCallException("Cannot read from the MQTT broker.", Reason.UNREACHABLE);
        }
    }

    private void send(int first, byte[] body) {
        try {
            out.write(first);
            int length = body.length;
            do {
                int digit = length % 128;
                length /= 128;
                out.write(length > 0 ? digit | 0x80 : digit);
            } while (length > 0);
            out.write(body);
            out.flush();
        } catch (IOException e) {
            throw new IntegrationCallException("Cannot write to the MQTT broker.", Reason.UNREACHABLE);
        }
    }

    private static void writeString(ByteArrayOutputStream body, String value) {
        byte[] bytes = value.getBytes(StandardCharsets.UTF_8);
        body.write(bytes.length >> 8);
        body.write(bytes.length & 0xff);
        body.writeBytes(bytes);
    }

    private static IntegrationCallException unexpected() {
        return new IntegrationCallException(SERVICE + " sent an answer that is not MQTT.", Reason.BAD_RESPONSE);
    }

    @Override
    public void close() {
        try {
            if (!socket.isClosed()) {
                out.write(new byte[]{(byte) 0xE0, 0});
                out.flush();
            }
        } catch (IOException ignored) {
            // Closing anyway.
        }
        try {
            socket.close();
        } catch (IOException ignored) {
            // Nothing left to do.
        }
    }
}
