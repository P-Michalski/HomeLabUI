package com.example.backend.application.dto.capacity;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** The capacity page: how full each storage is, how fast it grows, and when it will be full. */
public final class CapacityDtos {
    private CapacityDtos() {
    }

    public record CapacityReport(Instant generatedAt, List<Resource> resources) {
    }

    /**
     * One storage.
     *
     * @param trend           COLLECTING, GROWING, STEADY or SHRINKING
     * @param perDay          bytes added per day (negative when it shrinks); null while collecting
     * @param fullAt          when it will be full at the current rate; null unless growing
     * @param serviceEstimate when the service itself expects it to be full, if it says (PBS does)
     * @param status          OK, WARNING (over 85% or full within 14 days) or BAD (over 95% or full within 3 days)
     * @param times           sample times of the last 30 days (seconds), for the chart
     * @param percents        how full it was at those times
     */
    public record Resource(UUID integrationId, String integrationName, String integrationType, String key, String label, String kind,
                           double used, double total, double percent, String trend, Double perDay, Double daysToFull, Instant fullAt,
                           Instant serviceEstimate, String status, Instant lastSample, List<Long> times, List<Double> percents) {
    }
}
