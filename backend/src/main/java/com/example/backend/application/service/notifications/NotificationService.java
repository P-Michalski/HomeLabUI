package com.example.backend.application.service.notifications;

import com.example.backend.application.dto.notifications.NotificationDtos.ChannelRequest;
import com.example.backend.application.dto.notifications.NotificationDtos.ChannelResponse;
import com.example.backend.application.dto.notifications.NotificationDtos.SettingsDto;
import com.example.backend.domain.notifications.*;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

/** A user's notification channels and rules. */
@Service
@RequiredArgsConstructor
public class NotificationService {
    static final int MAX_CHANNELS = 20;
    static final String PUBLIC_NTFY = "https://ntfy.sh/";
    private static final List<String> DISCORD_WEBHOOKS = List.of("https://discord.com/api/webhooks/", "https://discordapp.com/api/webhooks/",
            "https://ptb.discord.com/api/webhooks/", "https://canary.discord.com/api/webhooks/");
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final NotificationChannelRepository channels;
    private final NotificationSettingsRepository settings;
    private final ProblemNotifier notifier;

    @Transactional(readOnly = true)
    public List<ChannelResponse> channels(UUID userId) {
        return channels.findByUserIdOrderByCreatedAt(userId).stream().map(ChannelResponse::from).toList();
    }

    @Transactional
    public ChannelResponse create(User user, ChannelRequest request) {
        UUID userId = user.getId();
        if (channels.findByUserIdOrderByCreatedAt(userId).size() >= MAX_CHANNELS) {
            throw new IllegalStateException("You can have at most " + MAX_CHANNELS + " notification channels.");
        }
        NotificationChannel channel = NotificationChannel.builder().id(UUID.randomUUID()).userId(userId).build();
        apply(channel, request, user.getRole() == Role.ADMIN);
        return ChannelResponse.from(channels.save(channel));
    }

    @Transactional
    public ChannelResponse update(User user, UUID id, ChannelRequest request) {
        NotificationChannel channel = owned(user.getId(), id);
        if (channel.getType() != request.type()) {
            // Another kind of service: the old token or webhook means nothing there.
            channel.setSecret(null);
        }
        apply(channel, request, user.getRole() == Role.ADMIN);
        channel.setLastError(null);
        return ChannelResponse.from(channels.save(channel));
    }

    @Transactional
    public void delete(UUID userId, UUID id) {
        channels.delete(owned(userId, id));
    }

    /** Sends a sample message; throws NotificationSender.SendException with a readable reason when it fails. */
    public ChannelResponse test(User user, UUID id) {
        NotificationChannel channel = owned(user.getId(), id);
        validate(channel, user.getRole() == Role.ADMIN);
        notifier.sendTest(channel, notifier.writesPolish(user.getId(), settings.findById(user.getId()).orElse(null)));
        return ChannelResponse.from(channel);
    }

    @Transactional(readOnly = true)
    public SettingsDto settings(UUID userId) {
        return SettingsDto.from(settings.findById(userId).orElseGet(() -> NotificationSettings.defaults(userId)));
    }

    @Transactional
    public SettingsDto saveSettings(UUID userId, SettingsDto request) {
        NotificationSettings rules = settings.findById(userId).orElseGet(() -> NotificationSettings.defaults(userId));
        rules.setMinSeverity(request.minSeverity());
        rules.setDelayMinutes(request.delayMinutes());
        rules.setNotifyResolved(request.notifyResolved());
        rules.setLanguage(request.language());
        return SettingsDto.from(settings.save(rules));
    }

    private NotificationChannel owned(UUID userId, UUID id) {
        return channels.findByIdAndUserId(id, userId).orElseThrow(() -> new ResourceNotFoundException("Notification channel not found"));
    }

    private static void apply(NotificationChannel channel, ChannelRequest request, boolean admin) {
        channel.setName(request.name().trim());
        channel.setType(request.type());
        channel.setTarget(blankToNull(request.target()));
        if (request.secret() != null && !request.secret().isBlank()) {
            channel.setSecret(request.secret().trim());
        }
        if (request.enabled() != null) channel.setEnabled(request.enabled());
        validate(channel, admin);
    }

    /**
     * Checks that the fields the type needs are there, before anything is saved or sent.
     *
     * The server sends the notifications, so an address is a request from inside the home network. Only
     * administrators may point a channel at any address (their own ntfy, Gotify or a webhook); everyone else
     * can use ntfy.sh, Discord, Telegram and e-mail, whose addresses are fixed. Otherwise any user could use
     * the test button to probe the network.
     */
    static void validate(NotificationChannel channel, boolean admin) {
        String target = channel.getTarget();
        boolean secret = channel.getSecret() != null && !channel.getSecret().isBlank();
        switch (channel.getType()) {
            case NTFY -> {
                requireUrl(target, "the address");
                if (!admin && !target.startsWith(PUBLIC_NTFY)) {
                    throw new IllegalStateException("Only administrators can use their own ntfy server. Use a topic on ntfy.sh (" + PUBLIC_NTFY + "…).");
                }
            }
            case WEBHOOK -> {
                if (!admin) throw new IllegalStateException("Only administrators can send notifications to a webhook.");
                requireUrl(target, "the address");
            }
            case GOTIFY -> {
                if (!admin) throw new IllegalStateException("Only administrators can send notifications to Gotify.");
                requireUrl(target, "the server address");
                if (!secret) throw new IllegalStateException("Gotify needs an application token.");
            }
            case DISCORD -> {
                if (!secret) throw new IllegalStateException("Discord needs the webhook URL.");
                if (DISCORD_WEBHOOKS.stream().noneMatch(channel.getSecret()::startsWith)) {
                    throw new IllegalStateException("Paste a Discord webhook URL (https://discord.com/api/webhooks/…).");
                }
            }
            case TELEGRAM -> {
                if (target == null) throw new IllegalStateException("Telegram needs the chat ID.");
                if (!secret) throw new IllegalStateException("Telegram needs the bot token.");
            }
            case EMAIL -> {
                if (target == null || !EMAIL.matcher(target).matches()) throw new IllegalStateException("Enter a valid e-mail address.");
            }
        }
    }

    private static void requireUrl(String value, String what) {
        if (value == null || !(value.startsWith("http://") || value.startsWith("https://"))) {
            throw new IllegalStateException("Enter " + what + " starting with http:// or https://.");
        }
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
