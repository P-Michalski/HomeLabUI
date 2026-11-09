package com.example.backend.application.dto.integrations.gotify;

/** Response shapes for the Gotify widgets. */
public final class GotifyDtos {
    private GotifyDtos() {
    }

    public record Overview(String version, String health, long applications, long clients, long messages, long highPriority) {
    }

    public record Application(String name, String description, long messages, Long lastUsed) {
    }

    public record Message(String application, String title, String text, long priority, Long date) {
    }
}
