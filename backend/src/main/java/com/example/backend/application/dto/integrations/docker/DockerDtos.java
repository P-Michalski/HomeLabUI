package com.example.backend.application.dto.integrations.docker;

import java.util.List;

/** Response shapes for the Docker Engine widgets. Environment variables and labels other than the Compose project are never included. */
public final class DockerDtos {
    private DockerDtos() {
    }

    public record Overview(String name, String version, String apiVersion, String operatingSystem, long cpus, long memory,
                           long containers, long running, long paused, long stopped, long unhealthy, long images) {
    }

    /**
     * One container. {@code health} is healthy, unhealthy or starting when the image has a health check.
     *
     * @param project the Docker Compose project it belongs to, if any
     * @param ports   ports published on the host
     */
    public record Container(String id, String name, String image, String state, String status, String health, String project,
                            List<Integer> ports, Long created) {
    }

    /** A Docker Compose project: how many of its containers run. */
    public record Stack(String name, long running, long total, List<String> services) {
    }
}
