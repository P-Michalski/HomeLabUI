package com.example.backend.application.dto.integrations.wud;

/** Response shapes for the WhatsUpDocker widgets. */
public final class WhatsUpDockerDtos {
    private WhatsUpDockerDtos() {
    }

    public record Overview(String version, long containers, long running, long updates, long watchers, long triggers) {
    }

    public record Container(String name, String image, String status, String current, boolean updateAvailable, String updateKind, String available, String difference, String stack, String error) {
    }
}
