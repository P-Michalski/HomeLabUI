package com.example.backend.application.dto.integrations.grafana;

import java.util.List;

/** Response shapes for the Grafana widgets. Datasource credentials and URLs are never included. */
public final class GrafanaDtos {
    private GrafanaDtos() {
    }

    /** {@code latestVersion} and {@code updateAvailable} come from Grafana's own update check, which may be turned off. */
    public record Overview(String version, String latestVersion, boolean updateAvailable, long dashboards, long datasources, long datasourcesFailing, long alertsFiring, long alertsPending) {
    }

    /** One alert rule with its state: firing, pending, inactive, nodata or error. */
    public record AlertRule(String name, String folder, String state, String severity, String summary, Long activeSince) {
    }

    /** One datasource and whether Grafana can query it. {@code healthy} is null for types without a health check. */
    public record Datasource(String name, String type, boolean isDefault, Boolean healthy, String message) {
    }

    public record Dashboard(String title, String folder, String path, List<String> tags) {
    }
}
