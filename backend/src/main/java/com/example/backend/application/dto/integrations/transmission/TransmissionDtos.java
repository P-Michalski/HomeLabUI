package com.example.backend.application.dto.integrations.transmission;

import java.util.List;

/** Response shapes for the Transmission widgets. */
public final class TransmissionDtos {
    private TransmissionDtos() {
    }

    public record Overview(String version, double downloadRate, double uploadRate, long torrents, long downloading, long seeding, long stopped, long problems, Long freeSpace) {
    }

    public record Torrent(String name, String group, List<String> labels, double percent, long size, double downloadRate, double uploadRate, Long secondsLeft, double ratio, String error) {
    }

    /** The list is cut to a sensible number of rows, so the total is reported separately. */
    public record TorrentList(long total, List<Torrent> items) {
    }

    public record Label(String name, long torrents, long size) {
    }
}
