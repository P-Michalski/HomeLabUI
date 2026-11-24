package com.example.backend.application.dto.integrations.dockge;

import java.util.List;

/** Response shapes for the Dockge widgets. Compose files and .env contents are never included. */
public final class DockgeDtos {
    private DockgeDtos() {
    }

    public record Overview(long stacks, long running, long stopped, long notManaged, String version, String latestVersion,
                           boolean updateAvailable) {
    }

    /**
     * One Compose stack.
     *
     * @param status  RUNNING, STOPPED, CREATED (files only, never started) or UNKNOWN
     * @param managed whether its compose file is in Dockge's stacks folder; only those can be started and stopped
     */
    public record Stack(String name, String status, boolean managed, List<String> tags) {
    }
}
