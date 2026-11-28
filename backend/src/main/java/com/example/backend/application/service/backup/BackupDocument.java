package com.example.backend.application.service.backup;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * A backup of the app's configuration: everything an administrator set up, so it can be moved to a new instance or
 * brought back after a mistake. Not in it: passwords, two-step secrets and passkeys of accounts, sessions, history,
 * the problem log and the audit log.
 * <p>
 * Secrets of integrations and notification channels are only in it when a passphrase was given; they are then
 * encrypted with a key derived from it. IDs are the ones of the instance the backup came from: a restore matches
 * things by name and maps the IDs.
 *
 * @param checksum SHA-256 of the document with this field empty, to notice a damaged or edited file
 */
public record BackupDocument(String format, int version, ZonedDateTime createdAt, String createdBy, String schemaVersion,
                             Secrets secrets, List<Plugin> plugins, List<IntegrationEntry> integrations, List<UserEntry> users,
                             List<Permission> permissions, List<Board> dashboards, List<AutomationEntry> automations,
                             List<NotificationSettingsEntry> notificationSettings, List<Channel> notificationChannels, String checksum) {
    public static final String FORMAT = "homelab-ui-backup";
    public static final int VERSION = 1;

    /**
     * How the secrets in this backup are protected.
     *
     * @param check a known text encrypted with the key, to tell a wrong passphrase from a damaged file
     */
    public record Secrets(boolean included, String kdf, int iterations, String salt, String check) {
    }

    public record Plugin(String id, String definition) {
    }

    /**
     * @param credentials the login fields that are not secret (user name, header name…)
     * @param secret      the secret fields, encrypted; null when the backup has no secrets
     */
    public record IntegrationEntry(UUID id, String name, String type, String url, String authType, Map<String, Object> settings,
                                   boolean active, Integer rotationDays, Map<String, String> credentials, String secret) {
    }

    public record UserEntry(UUID id, String username, String email, String firstName, String lastName, String role, String provider,
                            boolean enabled, String locale, String themeConfig, boolean twoStepRequired) {
    }

    public record Permission(UUID user, UUID integration, boolean canRead, boolean canExecute) {
    }

    public record Board(UUID id, UUID user, String name, String icon, List<Widget> widgets) {
    }

    public record Widget(UUID integration, String type, int x, int y, int width, int height, Map<String, Object> settings) {
    }

    public record AutomationEntry(UUID id, UUID owner, String name, boolean enabled, String trigger, Map<String, Object> triggerConfig,
                                  List<Map<String, Object>> actions, int cooldownMinutes) {
    }

    public record NotificationSettingsEntry(UUID user, String minSeverity, int delayMinutes, boolean notifyResolved, String language) {
    }

    /** @param hasSecret whether the channel had a secret, also when the backup does not carry it */
    public record Channel(UUID id, UUID user, String name, String type, String target, boolean enabled, boolean hasSecret, String secret) {
    }
}
