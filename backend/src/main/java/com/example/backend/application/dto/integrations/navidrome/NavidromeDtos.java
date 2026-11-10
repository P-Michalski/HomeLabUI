package com.example.backend.application.dto.integrations.navidrome;

/** Response shapes for the Navidrome widgets. */
public final class NavidromeDtos {
    private NavidromeDtos() {
    }

    public record Overview(String version, long songs, long albums, long artists, boolean scanning, Long lastScan) {
    }

    public record NowPlaying(String title, String artist, String album, String user, String player, long minutesAgo) {
    }

    public record Album(String name, String artist, Long year, long songs, double durationSeconds, Long added) {
    }

    public record Genre(String name, long songs, long albums) {
    }
}
