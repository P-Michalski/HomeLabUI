package com.example.backend.application.dto.integrations.qbittorrent;

import java.util.List;

/** Response shapes for the QBittorrent widgets. */
public final class QBittorrentDtos {
    private QBittorrentDtos() {
    }

    public record Overview(
            String version,
            double downloadRate,
            double uploadRate,
            long torrents,
            long downloading,
            long seeding,
            long stopped,
            long problems,
            long freeSpace,
            long dhtNodes,
            String connection
    ) {
    }

    public record Torrent(String name, String state, String group, String category, double percent, long size, double downloadRate, double uploadRate, Long secondsLeft, double ratio, String hash) {
    }

    /** The list is cut to a sensible number of rows, so the total is reported separately. */
    public record TorrentList(long total, List<Torrent> items) {
    }

    public record Category(String name, long torrents, long size) {
    }
}
