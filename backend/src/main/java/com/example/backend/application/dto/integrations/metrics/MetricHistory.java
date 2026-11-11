package com.example.backend.application.dto.integrations.metrics;

import java.util.List;

/** Recorded numbers of one integration, ready for a chart. Times are in seconds. */
public record MetricHistory(List<Long> times, List<Series> series) {
    public record Series(String metric, String label, List<Double> values) {
    }

    /** A recorded number and the name it has on the chart. */
    public record Metric(String key, String label) {
    }
}
