package com.example.backend.application.dto.integrations.changedetection;

/** Response shapes for the Changedetection widgets. */
public final class ChangedetectionDtos {
    private ChangedetectionDtos() {
    }

    public record Overview(String version, long watches, long unviewed, long failing, long paused, long queued, boolean updateAvailable) {
    }

    public record Watch(String name, String url, boolean paused, boolean unviewed, Long lastChanged, Long lastChecked, String error) {
    }
}
