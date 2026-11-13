package com.example.backend.application.service.notifications;

import com.example.backend.domain.notifications.NotificationChannel;
import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Delivers one message to one channel. Each service gets the format it understands: ntfy and Gotify get a
 * title, text and priority, Discord an embed, Telegram plain text, a webhook JSON with every field, and
 * e-mail a short text message.
 */
@Slf4j
@Component
public class NotificationSender {
    private static final Duration TIMEOUT = Duration.ofSeconds(10);

    /** What to send. Kind is "bad", "warning", "resolved" or "test". */
    public record Message(String kind, String title, String text, String link, Map<String, Object> data) {
    }

    /** Delivery failed; the message is shown to the user next to the channel. */
    public static class SendException extends RuntimeException {
        public SendException(String message) {
            super(message);
        }
    }

    private final HttpClient http;
    private final JsonMapper jsonMapper;
    private final ObjectProvider<JavaMailSender> mailSender;

    @Value("${app.mail.from:noreply@homelabui.local}")
    private String mailFrom;

    @Value("${spring.mail.host:}")
    private String mailHost = "";

    @Autowired
    public NotificationSender(JsonMapper jsonMapper, ObjectProvider<JavaMailSender> mailSender) {
        this(HttpClient.newBuilder().connectTimeout(TIMEOUT).followRedirects(HttpClient.Redirect.NORMAL).build(), jsonMapper, mailSender);
    }

    NotificationSender(HttpClient http, JsonMapper jsonMapper, ObjectProvider<JavaMailSender> mailSender) {
        this.http = http;
        this.jsonMapper = jsonMapper;
        this.mailSender = mailSender;
    }

    public void send(NotificationChannel channel, Message message) {
        switch (channel.getType()) {
            case NTFY -> ntfy(channel, message);
            case GOTIFY -> gotify(channel, message);
            case DISCORD -> discord(channel, message);
            case TELEGRAM -> telegram(channel, message);
            case WEBHOOK -> webhook(channel, message);
            case EMAIL -> email(channel, message);
        }
    }

    private void ntfy(NotificationChannel channel, Message message) {
        HttpRequest.Builder request = request(channel.getTarget())
                .header("Content-Type", "text/plain; charset=utf-8")
                .header("Title", asciiHeader(message.title()))
                .header("Priority", switch (message.kind()) {
                    case "bad" -> "high";
                    case "warning" -> "default";
                    default -> "low";
                })
                .header("Tags", switch (message.kind()) {
                    case "bad" -> "rotating_light";
                    case "warning" -> "warning";
                    case "resolved" -> "white_check_mark";
                    default -> "bell";
                })
                .POST(HttpRequest.BodyPublishers.ofString(message.text(), StandardCharsets.UTF_8));
        if (message.link() != null) request.header("Click", message.link());
        if (hasText(channel.getSecret())) request.header("Authorization", "Bearer " + channel.getSecret());
        expectSuccess("ntfy", request.build());
    }

    private void gotify(NotificationChannel channel, Message message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("title", message.title());
        body.put("message", message.text() + (message.link() == null ? "" : "\n" + message.link()));
        body.put("priority", switch (message.kind()) {
            case "bad" -> 8;
            case "warning" -> 5;
            default -> 2;
        });
        HttpRequest request = request(trimSlash(channel.getTarget()) + "/message")
                .header("X-Gotify-Key", required(channel.getSecret(), "Gotify needs an application token."))
                .header("Content-Type", "application/json")
                .POST(json(body))
                .build();
        expectSuccess("Gotify", request);
    }

    private void discord(NotificationChannel channel, Message message) {
        Map<String, Object> embed = new LinkedHashMap<>();
        embed.put("title", cut(message.title(), 256));
        embed.put("description", cut(message.text(), 4000));
        embed.put("color", switch (message.kind()) {
            case "bad" -> 0xDC2626;
            case "warning" -> 0xD97706;
            case "resolved" -> 0x16A34A;
            default -> 0x2563EB;
        });
        if (message.link() != null && message.link().startsWith("http")) embed.put("url", message.link());
        HttpRequest request = request(required(channel.getSecret(), "Discord needs the webhook URL."))
                .header("Content-Type", "application/json")
                .POST(json(Map.of("username", "HomeLabUI", "embeds", java.util.List.of(embed))))
                .build();
        expectSuccess("Discord", request);
    }

    private void telegram(NotificationChannel channel, Message message) {
        String token = required(channel.getSecret(), "Telegram needs the bot token.");
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("chat_id", required(channel.getTarget(), "Telegram needs the chat ID."));
        body.put("text", message.title() + "\n" + message.text() + (message.link() == null ? "" : "\n" + message.link()));
        body.put("disable_web_page_preview", true);
        HttpRequest request = request("https://api.telegram.org/bot" + URLEncoder.encode(token, StandardCharsets.UTF_8) + "/sendMessage")
                .header("Content-Type", "application/json")
                .POST(json(body))
                .build();
        expectSuccess("Telegram", request);
    }

    private void webhook(NotificationChannel channel, Message message) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("kind", message.kind());
        body.put("title", message.title());
        body.put("text", message.text());
        body.put("link", message.link());
        body.putAll(message.data());
        HttpRequest.Builder request = request(channel.getTarget())
                .header("Content-Type", "application/json")
                .POST(json(body));
        if (hasText(channel.getSecret())) request.header("Authorization", "Bearer " + channel.getSecret());
        expectSuccess("The webhook", request.build());
    }

    private void email(NotificationChannel channel, Message message) {
        JavaMailSender sender = mailSender.getIfAvailable();
        if (sender == null || mailHost == null || mailHost.isBlank()) throw new SendException("E-mail is not set up on the server (MAIL_HOST and the other MAIL_ settings).");
        try {
            MimeMessage mail = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mail, false, "UTF-8");
            helper.setTo(required(channel.getTarget(), "An e-mail address is needed."));
            helper.setFrom(mailFrom);
            helper.setSubject(message.title());
            helper.setText(message.text() + (message.link() == null ? "" : "\n\n" + message.link()));
            sender.send(mail);
        } catch (Exception e) {
            log.debug("E-mail notification failed", e);
            throw new SendException("The e-mail could not be sent: " + e.getMessage());
        }
    }

    private HttpRequest.Builder request(String url) {
        if (!hasText(url) || !(url.startsWith("http://") || url.startsWith("https://"))) {
            throw new SendException("The address must start with http:// or https://.");
        }
        try {
            return HttpRequest.newBuilder(URI.create(url)).timeout(TIMEOUT).header("User-Agent", "HomeLabUI");
        } catch (IllegalArgumentException e) {
            throw new SendException("The address is not valid.");
        }
    }

    private HttpRequest.BodyPublisher json(Object body) {
        return HttpRequest.BodyPublishers.ofString(jsonMapper.writeValueAsString(body), StandardCharsets.UTF_8);
    }

    private void expectSuccess(String service, HttpRequest request) {
        HttpResponse<String> response;
        try {
            response = http.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (IOException e) {
            throw new SendException(service + " could not be reached.");
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new SendException(service + " did not answer.");
        }
        int status = response.statusCode();
        if (status < 200 || status >= 300) {
            String hint = status == 401 || status == 403 ? " Check the token." : status == 404 ? " Check the address." : "";
            throw new SendException(service + " answered with HTTP " + status + "." + hint);
        }
    }

    /** HTTP headers must be plain ASCII, so ntfy titles drop anything else. */
    static String asciiHeader(String text) {
        String ascii = java.text.Normalizer.normalize(text, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replace('ł', 'l').replace('Ł', 'L')
                .replaceAll("[^\\x20-\\x7E]", "")
                .trim();
        return cut(ascii, 200);
    }

    private static String required(String value, String message) {
        if (!hasText(value)) throw new SendException(message);
        return value.trim();
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }

    private static String trimSlash(String url) {
        return url == null ? null : url.replaceAll("/+$", "");
    }

    private static String cut(String text, int max) {
        return text == null || text.length() <= max ? text : text.substring(0, max - 1) + "…";
    }
}
