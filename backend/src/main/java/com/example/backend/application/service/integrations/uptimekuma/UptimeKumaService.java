package com.example.backend.application.service.integrations.uptimekuma;

import com.example.backend.application.dto.integrations.uptimekuma.UptimeKumaMonitorDto;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Reads monitor data from Uptime Kuma's Prometheus endpoint, the part of its API that accepts API keys. */
@Service
@RequiredArgsConstructor
public class UptimeKumaService {
    private static final Pattern SAMPLE =
            Pattern.compile("^([a-zA-Z_:][a-zA-Z0-9_:]*)\\{(.*)}\\s+(\\S+)(?:\\s+-?\\d+)?$");
    private static final Pattern LABEL =
            Pattern.compile("([a-zA-Z_][a-zA-Z0-9_]*)=\"((?:[^\"\\\\]|\\\\.)*)\"");

    private final IntegrationHttpClientFactory httpClientFactory;

    public List<UptimeKumaMonitorDto> getMonitors(Integration integration) {
        String metrics = httpClientFactory.getRestClientBuilder(integration).build()
                .get()
                .uri("/metrics")
                .retrieve()
                .body(String.class);

        if (metrics == null || !metrics.contains("monitor_status")) {
            throw new IllegalStateException("The service did not return Uptime Kuma metrics.");
        }

        return parseMetrics(metrics);
    }

    static List<UptimeKumaMonitorDto> parseMetrics(String metrics) {
        Map<String, MonitorSamples> monitors = new LinkedHashMap<>();

        for (String line : metrics.split("\\R")) {
            Matcher sample = SAMPLE.matcher(line.trim());
            if (line.startsWith("#") || !sample.matches()) {
                continue;
            }

            Map<String, String> labels = parseLabels(sample.group(2));
            String key = labels.getOrDefault("monitor_id", labels.get("monitor_name"));
            Double value = parseValue(sample.group(3));
            if (key == null || value == null) {
                continue;
            }

            monitors.computeIfAbsent(key, id -> new MonitorSamples(id, labels))
                    .add(sample.group(1), labels.get("window"), value);
        }

        return monitors.values().stream().map(MonitorSamples::toDto).toList();
    }

    private static Map<String, String> parseLabels(String text) {
        Map<String, String> labels = new HashMap<>();
        Matcher label = LABEL.matcher(text);
        while (label.find()) {
            labels.put(label.group(1), label.group(2).replaceAll("\\\\(.)", "$1"));
        }
        return labels;
    }

    private static Double parseValue(String text) {
        try {
            double value = Double.parseDouble(text);
            return Double.isFinite(value) ? value : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static final class MonitorSamples {
        private final String id;
        private final String name;
        private final String type;
        private final Map<String, Double> uptimeRatio = new LinkedHashMap<>();
        private final Map<String, Double> averageResponseMs = new LinkedHashMap<>();
        private String status = "UNKNOWN";
        private Double responseTimeMs;
        private Integer certDaysRemaining;
        private Boolean certValid;

        private MonitorSamples(String id, Map<String, String> labels) {
            this.id = id;
            this.name = labels.get("monitor_name");
            this.type = labels.get("monitor_type");
        }

        private void add(String metric, String window, double value) {
            switch (metric) {
                case "monitor_status" -> status = statusName((int) value);
                // Uptime Kuma reports -1 when it has no response time to show.
                case "monitor_response_time" -> responseTimeMs = value < 0 ? null : value;
                case "monitor_response_time_seconds" -> {
                    if (window != null && value >= 0) {
                        averageResponseMs.put(window, value * 1000);
                    }
                }
                case "monitor_uptime_ratio" -> {
                    if (window != null) {
                        uptimeRatio.put(window, value);
                    }
                }
                case "monitor_cert_days_remaining" -> certDaysRemaining = (int) value;
                case "monitor_cert_is_valid" -> certValid = value == 1;
                default -> {
                }
            }
        }

        private static String statusName(int code) {
            return switch (code) {
                case 0 -> "DOWN";
                case 1 -> "UP";
                case 2 -> "PENDING";
                case 3 -> "MAINTENANCE";
                default -> "UNKNOWN";
            };
        }

        private UptimeKumaMonitorDto toDto() {
            return new UptimeKumaMonitorDto(
                    id, name, type, status, responseTimeMs,
                    uptimeRatio, averageResponseMs, certDaysRemaining, certValid
            );
        }
    }
}
