package com.example.backend.domain.notifications;

/** How a notification is delivered. Which fields a channel needs depends on the type. */
public enum NotificationChannelType {
    /** target: topic URL, e.g. https://ntfy.sh/homelab; secret: optional access token. */
    NTFY,
    /** target: server URL; secret: application token. */
    GOTIFY,
    /** secret: webhook URL. */
    DISCORD,
    /** target: chat ID; secret: bot token. */
    TELEGRAM,
    /** target: URL that receives JSON; secret: optional bearer token. */
    WEBHOOK,
    /** target: e-mail address. Needs the backend's mail settings. */
    EMAIL
}
