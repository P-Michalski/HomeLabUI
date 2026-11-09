package com.example.backend.application.dto.integrations.audiobookshelf;

/** Response shapes for the Audiobookshelf widgets. */
public final class AudiobookshelfDtos {
    private AudiobookshelfDtos() {
    }

    public record Overview(String version, long libraries, long items, long authors, long size, double durationSeconds, long listening) {
    }

    public record Library(String name, String type, long items, long size, double durationSeconds) {
    }

    public record RecentItem(String title, String author, String library, Long added) {
    }

    public record Session(String title, String author, String device, double percent) {
    }
}
