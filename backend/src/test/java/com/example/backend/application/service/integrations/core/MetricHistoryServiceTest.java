package com.example.backend.application.service.integrations.core;

import com.example.backend.application.dto.integrations.metrics.MetricHistory;
import com.example.backend.application.dto.integrations.metrics.MetricHistory.Metric;
import com.example.backend.domain.integrations.metrics.MetricSample;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class MetricHistoryServiceTest {
    private static final Instant START = Instant.parse("2026-01-01T00:00:00Z");
    private static final List<Metric> METRICS = List.of(new Metric("cpu", "CPU"), new Metric("memory", "Memory"));

    private static MetricSample sample(long seconds, String metric, double value) {
        return MetricSample.builder().metric(metric).value(value).recordedAt(START.plusSeconds(seconds)).build();
    }

    @Test
    void anHourKeepsEveryFiveMinuteSample() {
        List<MetricSample> samples = new ArrayList<>();
        for (int minute = 0; minute < 60; minute += 5) {
            samples.add(sample(minute * 60L, "cpu", minute));
            samples.add(sample(minute * 60L, "memory", 50));
        }

        MetricHistory history = MetricHistoryService.toHistory(samples, METRICS, START, Duration.ofHours(1));

        assertEquals(12, history.times().size());
        assertEquals(List.of("CPU", "Memory"), history.series().stream().map(MetricHistory.Series::label).toList());
        assertEquals(55.0, history.series().get(0).values().get(11));
    }

    @Test
    void aMonthIsAveragedIntoAFewPoints() {
        List<MetricSample> samples = new ArrayList<>();
        for (long second = 0; second < Duration.ofDays(31).toSeconds(); second += 300) {
            samples.add(sample(second, "cpu", 10));
        }

        MetricHistory history = MetricHistoryService.toHistory(samples, METRICS, START, Duration.ofDays(31));

        assertTrue(history.times().size() <= MetricHistoryService.MAX_POINTS);
        assertEquals(10.0, history.series().get(0).values().get(0));
        assertEquals(0.0, history.series().get(1).values().get(0));
    }

    @Test
    void noSamplesGiveAnEmptyChart() {
        assertTrue(MetricHistoryService.toHistory(List.of(), METRICS, START, Duration.ofHours(1)).times().isEmpty());
    }

    @Test
    void periodComesFromTheWidgetSettings() {
        assertEquals("week", MetricHistoryService.period(DashboardWidget.builder().settings(Map.of("period", "week")).build()));
        assertEquals("hour", MetricHistoryService.period(DashboardWidget.builder().settings(Map.of("period", "decade")).build()));
        assertEquals("hour", MetricHistoryService.period(DashboardWidget.builder().build()));
    }
}
