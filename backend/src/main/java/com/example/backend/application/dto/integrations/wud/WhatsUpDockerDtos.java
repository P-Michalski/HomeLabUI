package com.example.backend.application.dto.integrations.wud;

/** Response shapes for the WhatsUpDocker widgets. */
public final class WhatsUpDockerDtos {
    private WhatsUpDockerDtos() {
    }

    public record Overview(String version, long containers, long running, long updates, long watchers, long triggers) {
    }

    /**
     * One container. {@code updateTrigger} is the WUD trigger ("docker.local") that can update it, or null when WUD has
     * no docker or docker-compose trigger for it; {@code id} is the Docker container ID WUD knows it by.
     */
    public record Container(String name, String image, String status, String current, boolean updateAvailable, String updateKind, String available, String difference, String stack, String error,
                            String id, String updateTrigger) {
    }
}
