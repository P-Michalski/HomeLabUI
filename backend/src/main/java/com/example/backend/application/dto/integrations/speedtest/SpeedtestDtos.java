package com.example.backend.application.dto.integrations.speedtest;

/** Response shapes for the Speedtest Tracker widgets. Speeds are in bits per second. */
public final class SpeedtestDtos {
    private SpeedtestDtos() {
    }

    /**
     * One test. {@code status} is Speedtest Tracker's (completed, failed, running, ...); {@code healthy} is false when the
     * result is below the thresholds set in Speedtest Tracker, and null when none are set.
     */
    public record Result(long id, String status, Boolean healthy, Long downloadBits, Long uploadBits, Double ping, Double jitter,
                         Double packetLoss, String server, String isp, Long time) {
    }

    /** Averages and extremes over a period. */
    public record Stats(long tests, Long downloadAvg, Long downloadMin, Long downloadMax, Long uploadAvg, Long uploadMin, Long uploadMax,
                        Double pingAvg, Double pingMin, Double pingMax, String period) {
    }
}
