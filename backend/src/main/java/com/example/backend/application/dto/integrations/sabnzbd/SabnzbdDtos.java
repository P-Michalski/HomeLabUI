package com.example.backend.application.dto.integrations.sabnzbd;

/** Response shapes for the Sabnzbd widgets. */
public final class SabnzbdDtos {
    private SabnzbdDtos() {
    }

    public record Overview(String version, String status, double speed, long queued, double leftBytes, String timeLeft, double freeBytes, long day, long week, long month) {
    }

    public record QueueItem(String name, String status, String category, double percent, double sizeBytes, String timeLeft) {
    }

    public record HistoryItem(String name, String status, String category, long size, Long completed, String failure) {
    }

    public record Warning(String level, String text, Long time) {
    }
}
