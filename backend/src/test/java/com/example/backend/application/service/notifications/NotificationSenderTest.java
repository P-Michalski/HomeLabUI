package com.example.backend.application.service.notifications;

import com.example.backend.application.service.notifications.NotificationSender.Message;
import com.example.backend.domain.notifications.NotificationChannel;
import com.example.backend.domain.notifications.NotificationChannelType;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.ObjectProvider;
import tools.jackson.databind.json.JsonMapper;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

/** Sends to a small local HTTP server and checks what each service would receive. */
class NotificationSenderTest {
    record Received(String path, Map<String, List<String>> headers, String body) {
    }

    private HttpServer server;
    private final List<Received> received = new ArrayList<>();
    private int status = 200;
    private String base;
    private NotificationSender sender;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() throws Exception {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            received.add(new Received(exchange.getRequestURI().toString(), exchange.getRequestHeaders(),
                    new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)));
            exchange.sendResponseHeaders(status, -1);
            exchange.close();
        });
        server.start();
        base = "http://127.0.0.1:" + server.getAddress().getPort();
        sender = new NotificationSender(JsonMapper.builder().build(), mock(ObjectProvider.class));
    }

    @AfterEach
    void tearDown() {
        server.stop(0);
    }

    private static Message message() {
        return new Message("bad", "Nowy problem: Uptime Kuma", "🔴 Uptime Kuma: Website (DOWN)", "http://homelab.lan/problems",
                Map.of("problems", List.of(Map.of("title", "Website"))));
    }

    private static NotificationChannel channel(NotificationChannelType type, String target, String secret) {
        return NotificationChannel.builder().name("test").type(type).target(target).secret(secret).build();
    }

    @Test
    void ntfyGetsPlainTextWithAsciiTitleAndPriority() {
        sender.send(channel(NotificationChannelType.NTFY, base + "/homelab", "tk_secret"), message());
        Received request = received.get(0);
        assertEquals("/homelab", request.path());
        assertEquals("Nowy problem: Uptime Kuma", request.headers().get("Title").get(0));
        assertEquals("high", request.headers().get("Priority").get(0));
        assertEquals("Bearer tk_secret", request.headers().get("Authorization").get(0));
        assertEquals("http://homelab.lan/problems", request.headers().get("Click").get(0));
        assertTrue(request.body().contains("Website (DOWN)"));
    }

    @Test
    void gotifyGetsJsonWithTheAppToken() {
        sender.send(channel(NotificationChannelType.GOTIFY, base + "/", "app-token"), message());
        Received request = received.get(0);
        assertEquals("/message", request.path());
        assertEquals("app-token", request.headers().get("X-gotify-key").get(0));
        assertTrue(request.body().contains("\"priority\":8"));
    }

    @Test
    void discordGetsAnEmbedPostedToTheWebhook() {
        sender.send(channel(NotificationChannelType.DISCORD, null, base + "/api/webhooks/1/abc"), message());
        Received request = received.get(0);
        assertEquals("/api/webhooks/1/abc", request.path());
        assertTrue(request.body().contains("\"embeds\""));
        assertTrue(request.body().contains("\"color\":14427686"));
    }

    @Test
    void webhookGetsEveryField() {
        sender.send(channel(NotificationChannelType.WEBHOOK, base + "/hook", null), message());
        String body = received.get(0).body();
        assertTrue(body.contains("\"kind\":\"bad\""));
        assertTrue(body.contains("\"problems\":[{\"title\":\"Website\"}]"));
        assertNull(received.get(0).headers().get("Authorization"));
    }

    @Test
    void reportsRejectedTokensInWords() {
        status = 401;
        NotificationSender.SendException error = assertThrows(NotificationSender.SendException.class,
                () -> sender.send(channel(NotificationChannelType.NTFY, base + "/homelab", null), message()));
        assertEquals("ntfy answered with HTTP 401. Check the token.", error.getMessage());
    }

    @Test
    void refusesAddressesThatAreNotHttp() {
        assertThrows(NotificationSender.SendException.class,
                () -> sender.send(channel(NotificationChannelType.WEBHOOK, "file:///etc/passwd", null), message()));
        assertTrue(received.isEmpty());
    }

    @Test
    void emailNeedsTheMailSettings() {
        NotificationSender.SendException error = assertThrows(NotificationSender.SendException.class,
                () -> sender.send(channel(NotificationChannelType.EMAIL, "me@example.com", null), message()));
        assertTrue(error.getMessage().contains("MAIL_HOST"));
    }

    @Test
    void makesHeadersAscii() {
        assertEquals("Rozwiazane: zolta lodz", NotificationSender.asciiHeader("Rozwiązane: żółta łódź"));
    }
}
