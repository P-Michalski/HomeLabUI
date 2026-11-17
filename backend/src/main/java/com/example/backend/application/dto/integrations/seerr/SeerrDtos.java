package com.example.backend.application.dto.integrations.seerr;

import java.util.List;

/** Response shapes for the Jellyseerr (Seerr, Overseerr) widgets. */
public final class SeerrDtos {
    private SeerrDtos() {
    }

    public record Overview(String version, boolean updateAvailable, long total, long pending, long approved, long processing,
                           long available, long declined, long movies, long series, long openIssues) {
    }

    /**
     * One request. {@code status} is the request's: 1 pending approval, 2 approved, 3 declined, 4 failed, 5 completed.
     * {@code mediaStatus} is the title's: 1 unknown, 2 pending, 3 processing, 4 partly available, 5 available,
     * 6 blocklisted, 7 deleted.
     */
    public record Request(long id, String title, String year, String type, List<Integer> seasons, boolean is4k, int status,
                          int mediaStatus, String requestedBy, Long created) {
    }
}
