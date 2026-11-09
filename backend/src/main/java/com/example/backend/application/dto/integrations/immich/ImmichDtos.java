package com.example.backend.application.dto.integrations.immich;

import java.util.List;

/** Response shapes for the Immich widgets. */
public final class ImmichDtos {
    private ImmichDtos() {
    }

    public record Overview(String version, long photos, long videos, long usage, int users, double diskPercent) {
    }

    public record Storage(long diskUsed, long diskFree, long diskTotal, double diskPercent, long photosSize, long videosSize) {
    }

    /**
     * @param quota bytes allowed, or null when the user has no limit
     */
    public record UserUsage(String name, long photos, long videos, long usage, Long quota) {
    }

    public record Queue(String name, boolean paused, long active, long waiting, long failed, long delayed) {
    }

    public record VersionStatus(String current, String latest, boolean updateAvailable, String releaseUrl) {
    }

    public record Album(String name, long assets, boolean shared, Long lastUpdated) {
    }

    public record Library(String name, long assets, int importPaths, Long refreshed) {
    }

    public record Feature(String name, boolean enabled) {
    }

    public record Features(List<Feature> features) {
    }
}
