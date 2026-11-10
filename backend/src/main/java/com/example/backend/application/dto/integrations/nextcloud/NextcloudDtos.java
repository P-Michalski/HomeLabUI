package com.example.backend.application.dto.integrations.nextcloud;

import java.util.List;

/** Response shapes for the Nextcloud widgets. */
public final class NextcloudDtos {
    private NextcloudDtos() {
    }

    public record Overview(String version, long users, long files, long shares, long freeSpace, long activeLastDay) {
    }

    public record SystemStats(
            List<Double> loadAverage,
            int cpuCount,
            long memoryTotal,
            long memoryFree,
            long swapTotal,
            long swapFree,
            String phpVersion,
            String webServer,
            String database
    ) {
    }

    public record Activity(long lastFiveMinutes, long lastHour, long lastDay, long lastWeek, long lastMonth) {
    }

    public record Storage(
            long freeSpace,
            long files,
            long users,
            long disabledUsers,
            long homeStorages,
            long otherStorages,
            long databaseSize
    ) {
    }

    public record Shares(long total, long users, long groups, long links, long email, long talkRooms, long linksWithoutPassword, long federatedSent, long federatedReceived) {
    }

    /**
     * @param quota bytes allowed, or null when the account has no limit
     */
    public record Account(String id, String name, boolean enabled, long used, Long quota, Long lastLogin) {
    }

    public record AppUpdate(String name, String version) {
    }

    public record Updates(String version, String availableVersion, long installedApps, List<AppUpdate> appUpdates) {
    }

    public record Notification(long id, String app, String subject, Long time) {
    }
}
