package com.example.backend.application.dto.integrations.syncthing;

/** Response shapes for the Syncthing widgets. */
public final class SyncthingDtos {
    private SyncthingDtos() {
    }

    public record Overview(String version, long uptimeSeconds, int folders, int devicesConnected, int devicesTotal, long received, long sent) {
    }

    public record Folder(String label, String state, boolean paused, String type, long globalBytes, long needBytes, long needItems, long errors) {
    }

    public record Device(String name, boolean connected, boolean paused, String address, String clientVersion, long received, long sent, Long lastSeen) {
    }

    public record Endpoint(String kind, String name, String error) {
    }

    public record LogEntry(String message, Long time) {
    }

    /**
     * @param managedExternally true when updates come from elsewhere, such as a container image
     */
    public record UpdateStatus(String running, String latest, boolean newer, boolean managedExternally) {
    }
}
