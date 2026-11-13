package com.example.backend.application.service.notifications;

import com.example.backend.application.dto.notifications.NotificationDtos.ChannelRequest;
import com.example.backend.application.dto.notifications.NotificationDtos.ChannelResponse;
import com.example.backend.application.dto.notifications.NotificationDtos.SettingsDto;
import com.example.backend.domain.notifications.*;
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
    private static final Pattern EMAIL = Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    private final NotificationChannelRepository channels;
    private final NotificationSettingsRepository settings;
    private final ProblemNotifier notifier;

    @Transactional(readOnly = true)
    public List<ChannelResponse> channels(UUID userId) {
        return channels.findByUserIdOrderByCreatedAt(userId).stream().map(ChannelResponse::from).toList();
    }

    @Transactional
    public ChannelResponse create(UUID userId, ChannelRequest request) {
        if (channels.findByUserIdOrderByCreatedAt(userId).size() >= MAX_CHANNELS) {
            throw new IllegalStateException("You can have at most " + MAX_CHANNELS + " notification channels.");
        }
        NotificationChannel channel = NotificationChannel.builder().id(UUID.randomUUID()).userId(userId).build();
        apply(channel, request);
        return ChannelResponse.from(channels.save(channel));
    }

    @Transactional
    public ChannelResponse update(UUID userId, UUID id, ChannelRequest request) {
        NotificationChannel channel = owned(userId, id);
        if (channel.getType() != request.type()) {
            // Another kind of service: the old token or webhook means nothing there.
            channel.setSecret(null);
        }
        apply(channel, request);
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
        notifier.sendTest(channel, user.getLocale() != null && user.getLocale().startsWith("pl"));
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
        return SettingsDto.from(settings.save(rules));
    }

    private NotificationChannel owned(UUID userId, UUID id) {
        return channels.findByIdAndUserId(id, userId).orElseThrow(() -> new ResourceNotFoundException("Notification channel not found"));
    }

    private static void apply(NotificationChannel channel, ChannelRequest request) {
        channel.setName(request.name().trim());
        channel.setType(request.type());
        channel.setTarget(blankToNull(request.target()));
        if (request.secret() != null && !request.secret().isBlank()) {
            channel.setSecret(request.secret().trim());
        }
        if (request.enabled() != null) channel.setEnabled(request.enabled());
        validate(channel);
    }

    /** Checks that the fields the type needs are there, before anything is saved. */
    static void validate(NotificationChannel channel) {
        String target = channel.getTarget();
        boolean secret = channel.getSecret() != null && !channel.getSecret().isBlank();
        switch (channel.getType()) {
            case NTFY, WEBHOOK -> requireUrl(target, "the address");
            case GOTIFY -> {
                requireUrl(target, "the server address");
                if (!secret) throw new IllegalStateException("Gotify needs an application token.");
            }
            case DISCORD -> {
                if (!secret) throw new IllegalStateException("Discord needs the webhook URL.");
                requireUrl(channel.getSecret(), "the webhook URL");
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
