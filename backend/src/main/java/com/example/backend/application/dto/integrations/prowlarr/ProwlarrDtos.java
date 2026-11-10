package com.example.backend.application.dto.integrations.prowlarr;

/** Response shapes for the Prowlarr widgets. */
public final class ProwlarrDtos {
    private ProwlarrDtos() {
    }

    public record Overview(String version, long indexers, long enabled, long queries, long grabs, long failed, long applications, long healthIssues) {
    }

    public record Indexer(String name, String protocol, String privacy, boolean enabled, long queries, long grabs, long failed, long responseMs) {
    }

    public record Application(String name, String type, String syncLevel) {
    }

    public record HistoryEntry(String indexer, String event, String query, boolean successful, Long date) {
    }

    public record HealthIssue(String level, String message) {
    }
}
