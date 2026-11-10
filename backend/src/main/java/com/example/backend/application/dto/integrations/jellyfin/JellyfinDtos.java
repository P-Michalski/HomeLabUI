package com.example.backend.application.dto.integrations.jellyfin;

import java.util.List;

/** Response shapes for the Jellyfin widgets. */
public final class JellyfinDtos {
    private JellyfinDtos() {
    }

    public record Overview(String server, String version, boolean updateAvailable, boolean restartPending, long movies, long series, long episodes, long songs, long playing) {
    }

    public record Stream(String title, String user, String device, boolean paused, String method, double percent) {
    }

    public record LibraryFolder(String name, String type, List<String> locations) {
    }

    public record MediaItem(String title, String type, String detail, Long added) {
    }

    public record Activity(String name, String severity, Long time) {
    }

    public record Task(String name, String category, String state, Double percent, String lastResult, Long lastRun, String error) {
    }
}
