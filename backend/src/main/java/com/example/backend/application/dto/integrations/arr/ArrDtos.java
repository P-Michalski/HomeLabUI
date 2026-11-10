package com.example.backend.application.dto.integrations.arr;

import java.util.List;

/** Response shapes for the Arr widgets. */
public final class ArrDtos {
    private ArrDtos() {
    }

    public record Overview(String version, long titles, long monitored, long missing, long queued, long healthIssues, long sizeOnDisk) {
    }

    public record LibraryItem(String title, String detail, boolean monitored, double percent, long size) {
    }

    /** The library is cut to a sensible number of rows, so the total is reported separately. */
    public record Library(long total, List<LibraryItem> items) {
    }

    public record QueueItem(String title, String status, double percent, String timeLeft, long size) {
    }

    public record Scheduled(String title, String detail, Long date, boolean downloaded) {
    }

    public record Missing(long total, List<Scheduled> items) {
    }

    public record HealthIssue(String level, String source, String message) {
    }

    public record Disk(String path, long free, long total) {
    }
}
