package com.example.backend.application.dto.integrations.prometheus;

/** Response shapes for the Prometheus widgets. */
public final class PrometheusDtos {
    private PrometheusDtos() {
    }

    public record Overview(String version, long targetsUp, long targetsTotal, long firingAlerts, long pendingAlerts, long series, String retention, boolean configLoaded) {
    }

    public record Target(String job, String instance, String health, String lastError, double scrapeSeconds, Long lastScrape) {
    }

    public record Alert(String name, String state, String severity, String summary, Long activeSince) {
    }

    public record Rule(String name, String group, String type, String state, String health, String lastError) {
    }

    public record Metric(String name, long series) {
    }
}
