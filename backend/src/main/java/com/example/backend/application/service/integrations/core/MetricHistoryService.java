package com.example.backend.application.service.integrations.core;

import com.example.backend.application.dto.integrations.metrics.MetricHistory;
import com.example.backend.application.dto.integrations.metrics.MetricHistory.Metric;
import com.example.backend.application.dto.integrations.metrics.MetricHistory.Series;
import com.example.backend.domain.integrations.metrics.MetricSample;
import com.example.backend.domain.integrations.metrics.MetricSampleRepository;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

/** Reads the numbers that {@link MetricCollector} recorded, for the history chart widgets. */
@Service
@RequiredArgsConstructor
public class MetricHistoryService {
    /** Longer periods are averaged into this many points, so a month does not draw thousands of them. */
    static final int MAX_POINTS = 120;
    private static final Map<String, Duration> PERIODS = Map.of(
            "hour", Duration.ofHours(1),
            "day", Duration.ofDays(1),
            "week", Duration.ofDays(7),
            "month", Duration.ofDays(31));
    private static final String DEFAULT_PERIOD = "hour";

    private final MetricSampleRepository repository;
    private final Clock clock = Clock.systemUTC();

    /** The period chosen in the widget settings, the same setting the Proxmox charts use. */
    public static String period(DashboardWidget widget) {
        Object period = widget.getSettings() == null ? null : widget.getSettings().get("period");
        return period instanceof String text && PERIODS.containsKey(text) ? text : DEFAULT_PERIOD;
    }

    public MetricHistory getHistory(UUID integrationId, String period, List<Metric> metrics) {
        Duration span = PERIODS.getOrDefault(period, PERIODS.get(DEFAULT_PERIOD));
        Instant since = clock.instant().minus(span);
        return toHistory(repository.findByIntegrationIdAndRecordedAtAfterOrderByRecordedAtAsc(integrationId, since), metrics, since, span);
    }

    /** Groups samples into equal slices of the period and averages each slice. Slices without samples are skipped. */
    static MetricHistory toHistory(List<MetricSample> samples, List<Metric> metrics, Instant since, Duration span) {
        long sliceSeconds = Math.max(1, span.toSeconds() / MAX_POINTS);
        TreeMap<Long, List<MetricSample>> slices = new TreeMap<>();
        for (MetricSample sample : samples) {
            long slice = (sample.getRecordedAt().getEpochSecond() - since.getEpochSecond()) / sliceSeconds;
            slices.computeIfAbsent(slice, ignored -> new ArrayList<>()).add(sample);
        }

        List<Long> times = new ArrayList<>();
        Map<String, List<Double>> values = new HashMap<>();
        metrics.forEach(metric -> values.put(metric.key(), new ArrayList<>()));
        for (List<MetricSample> slice : slices.values()) {
            times.add(Math.round(slice.stream().mapToLong(sample -> sample.getRecordedAt().getEpochSecond()).average().orElse(0)));
            for (Metric metric : metrics) {
                values.get(metric.key()).add(slice.stream().filter(sample -> sample.getMetric().equals(metric.key()))
                        .mapToDouble(MetricSample::getValue).average().orElse(0));
            }
        }
        return new MetricHistory(times, metrics.stream().map(metric -> new Series(metric.key(), metric.label(), values.get(metric.key()))).toList());
    }
}
