package com.example.backend.application.service.notifications;

import com.example.backend.domain.notifications.NotificationChannel;
import com.example.backend.domain.notifications.NotificationChannelType;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

/** Which channels users and administrators may set up. */
class NotificationServiceTest {

    private static NotificationChannel channel(NotificationChannelType type, String target, String secret) {
        return NotificationChannel.builder().name("x").type(type).target(target).secret(secret).build();
    }

    private static void allowed(NotificationChannel channel, boolean admin) {
        assertDoesNotThrow(() -> NotificationService.validate(channel, admin));
    }

    private static void refused(NotificationChannel channel, boolean admin) {
        assertThrows(IllegalStateException.class, () -> NotificationService.validate(channel, admin));
    }

    @Test
    void usersGetServicesWithFixedAddresses() {
        allowed(channel(NotificationChannelType.NTFY, "https://ntfy.sh/my-lab", null), false);
        allowed(channel(NotificationChannelType.DISCORD, null, "https://discord.com/api/webhooks/1/abc"), false);
        allowed(channel(NotificationChannelType.TELEGRAM, "12345", "123:abc"), false);
        allowed(channel(NotificationChannelType.EMAIL, "me@example.com", null), false);
    }

    @Test
    void onlyAdministratorsPointChannelsAtTheirOwnServers() {
        NotificationChannel ownNtfy = channel(NotificationChannelType.NTFY, "http://192.168.1.20/alerts", null);
        NotificationChannel webhook = channel(NotificationChannelType.WEBHOOK, "http://192.168.1.30:5678/hook", null);
        NotificationChannel gotify = channel(NotificationChannelType.GOTIFY, "http://192.168.1.40", "token");
        refused(ownNtfy, false);
        refused(webhook, false);
        refused(gotify, false);
        allowed(ownNtfy, true);
        allowed(webhook, true);
        allowed(gotify, true);
    }

    @Test
    void discordMustBeADiscordWebhookForEveryone() {
        refused(channel(NotificationChannelType.DISCORD, null, "http://192.168.1.1/admin"), true);
        refused(channel(NotificationChannelType.DISCORD, null, "https://discord.com.evil.example/api/webhooks/1"), true);
    }

    @Test
    void requiredFieldsAreChecked() {
        refused(channel(NotificationChannelType.GOTIFY, "http://192.168.1.40", null), true);
        refused(channel(NotificationChannelType.TELEGRAM, null, "123:abc"), false);
        refused(channel(NotificationChannelType.EMAIL, "not-an-address", null), false);
        refused(channel(NotificationChannelType.WEBHOOK, "ftp://example.com", null), true);
    }
}
