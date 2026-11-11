package com.example.backend.application.service.integrations.core;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.metrics.MetricSample;
import com.example.backend.domain.integrations.metrics.MetricSampleRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/**
 * Records a few numbers from every active integration that offers them, so the history widgets can draw charts.
 * The interval and how long samples are kept can be changed with homelab.metrics.interval and homelab.metrics.retention.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class MetricCollector {
    private final IntegrationRepository integrationRepository;
    private final MetricSampleRepository sampleRepository;
    private final List<IntegrationAdapter> adapters;

    @Value("${homelab.metrics.retention:P31D}")
    private Duration retention;

    @Scheduled(initialDelayString = "${homelab.metrics.initial-delay:PT1M}", fixedDelayString = "${homelab.metrics.interval:PT5M}")
    public void collect() {
        Instant now = Instant.now();
        for (Integration integration : integrationRepository.findAllByIsActiveTrue()) {
            adapters.stream()
                    .filter(adapter -> adapter.getSupportedType() == integration.getType())
                    .findFirst()
                    .ifPresent(adapter -> record(integration, adapter, now));
        }
    }

    /** A service that cannot be reached simply gets no point this time, and the chart shows a gap. */
    private void record(Integration integration, IntegrationAdapter adapter, Instant now) {
        Map<String, Double> metrics;
        try {
            metrics = adapter.collectMetrics(integration);
        } catch (RuntimeException e) {
            log.debug("No metrics from integration {}: {}", integration.getId(), e.getMessage());
            return;
        }
        metrics.forEach((metric, value) -> {
            if (value != null && Double.isFinite(value)) {
                sampleRepository.save(MetricSample.builder().integrationId(integration.getId()).metric(metric).value(value).recordedAt(now).build());
            }
        });
    }

    @Scheduled(cron = "0 30 3 * * *")
    public void removeOldSamples() {
        int removed = sampleRepository.deleteRecordedBefore(Instant.now().minus(retention));
        log.debug("Removed {} old metric samples", removed);
    }
}
