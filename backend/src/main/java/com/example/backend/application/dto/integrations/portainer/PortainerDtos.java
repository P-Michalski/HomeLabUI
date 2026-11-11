package com.example.backend.application.dto.integrations.portainer;

/** Response shapes for the Portainer widgets. */
public final class PortainerDtos {
    private PortainerDtos() {
    }

    public record Overview(String version, boolean updateAvailable, long environments, long environmentsDown, long running, long stopped, long unhealthy, long stacks, long images) {
    }

    public record Environment(String name, long type, boolean up, String dockerVersion, long cpus, long memory, long running, long stopped, long unhealthy, long images, Long snapshotTime) {
    }

    public record Stack(String name, long type, boolean active, String environment) {
    }

    public record Container(String name, String environment, String image, String state, String status, String health, long endpointId, String id) {
    }
}
