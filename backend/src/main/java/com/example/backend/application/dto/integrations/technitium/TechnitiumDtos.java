package com.example.backend.application.dto.integrations.technitium;

/** Response shapes for the Technitium widgets. */
public final class TechnitiumDtos {
    private TechnitiumDtos() {
    }

    public record Overview(String version, long queries, long blocked, long cached, long failed, long clients, long zones, long blockedZones) {
    }

    public record Ranked(String name, long hits) {
    }

    public record Zone(String name, String type, boolean disabled, String dnssec, Long modified) {
    }

    public record UpdateStatus(String version, boolean updateAvailable, String latestVersion) {
    }
}
