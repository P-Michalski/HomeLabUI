package com.example.backend.application.dto.integrations.pulse;

/** Response shapes for the Pulse widgets. */
public final class PulseDtos {
    private PulseDtos() {
    }

    public record Overview(
            String version,
            long activeAlerts,
            long nodes,
            long vms,
            long containers,
            long healthy,
            long attention,
            long critical,
            long stale
    ) {
    }

    public record AttentionItem(String name, String type, String verdict, String reason) {
    }

    /** Percentages are null when Pulse has no reading for them. */
    public record Resource(String name, String type, String status, String verdict, Double cpuPercent, Double memoryPercent, Double diskPercent, long uptimeSeconds) {
    }

    public record Storage(String name, String status, Long used, Long total, Double percent) {
    }

    public record Alert(String id, String level, String resource, String message, Long since, boolean acknowledged) {
    }

    public record UpdateStatus(String version, boolean updateAvailable, String latestVersion, long infrastructureUpdates) {
    }
}
