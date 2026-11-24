package com.example.backend.application.dto.notifications;

import com.example.backend.domain.notifications.NotificationChannel;
import com.example.backend.domain.notifications.NotificationChannelType;
import com.example.backend.domain.notifications.NotificationSettings;
import jakarta.validation.constraints.*;

import java.time.Instant;
import java.util.UUID;

/** Requests and responses of the notification settings. Secrets go in, but never come back out. */
public final class NotificationDtos {
    private NotificationDtos() {
    }

    /** On update, a blank secret keeps the stored one. */
    public record ChannelRequest(
            @NotBlank @Size(max = 100) String name,
            @NotNull NotificationChannelType type,
            @Size(max = 500) String target,
            @Size(max = 2000) String secret,
            Boolean enabled) {
    }

    public record ChannelResponse(
            UUID id,
            String name,
            NotificationChannelType type,
            String target,
            boolean secretSet,
            boolean enabled,
            Instant lastSent,
            String lastError) {
        public static ChannelResponse from(NotificationChannel channel) {
            return new ChannelResponse(channel.getId(), channel.getName(), channel.getType(), channel.getTarget(),
                    channel.getSecret() != null && !channel.getSecret().isBlank(), channel.isEnabled(), channel.getLastSent(), channel.getLastError());
        }
    }

    public record SettingsDto(
            @NotNull @Pattern(regexp = "bad|warning") String minSeverity,
            @Min(0) @Max(1440) int delayMinutes,
            boolean notifyResolved,
            /* One of the app's languages (en, pl, de, fr, es, it, pt), or null for the account's language. */
            @Pattern(regexp = "en|pl|de|fr|es|it|pt") String language) {
        public static SettingsDto from(NotificationSettings settings) {
            return new SettingsDto(settings.getMinSeverity(), settings.getDelayMinutes(), settings.isNotifyResolved(), settings.getLanguage());
        }
    }
}
