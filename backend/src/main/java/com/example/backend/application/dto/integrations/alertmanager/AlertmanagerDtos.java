package com.example.backend.application.dto.integrations.alertmanager;

/** Response shapes for the Alertmanager widgets. */
public final class AlertmanagerDtos {
    private AlertmanagerDtos() {
    }

    public record Overview(String version, long active, long suppressed, long silences, long receivers, String cluster) {
    }

    public record Alert(String name, String severity, String state, String instance, String summary, Long since, java.util.Map<String, String> labels) {
    }

    public record Silence(String comment, String author, String matchers, String state, Long ends, String id) {
    }
}
