package com.example.backend.application.dto.integrations.authentik;

/** Response shapes for the authentik widgets. Event contexts (which can hold request details) are never passed on whole. */
public final class AuthentikDtos {
    private AuthentikDtos() {
    }

    /** {@code failedTasks} is null on versions without the task API (before 2025.8). */
    public record Overview(String version, String latestVersion, boolean outdated, long users, long applications, long sessions,
                           long failedSignIns24h, long outposts, long outpostsDown, Long failedTasks) {
    }

    /** One sign-in event: {@code action} is login, login_failed or logout. */
    public record SignIn(String user, String action, String ip, Long time, String place) {
    }

    public record Application(String name, String slug, String group, String provider, String providerType, String launchUrl) {
    }

    /**
     * An outpost (the proxy, LDAP or RADIUS component that does the actual sign-in for an application).
     *
     * @param lastSeen   seconds; null when no instance has ever connected
     * @param connected  whether an instance checked in within the last ten minutes
     */
    public record Outpost(String name, String type, long providers, Long lastSeen, String version, boolean outdated, boolean connected) {
    }
}
