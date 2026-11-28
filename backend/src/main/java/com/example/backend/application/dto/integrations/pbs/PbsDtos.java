package com.example.backend.application.dto.integrations.pbs;

/** Response shapes for the Proxmox Backup Server widgets. Times are epoch seconds. */
public final class PbsDtos {
    private PbsDtos() {
    }

    public record Overview(String version, long datastores, long groups, long snapshots, Long lastBackup, long failedTasks,
                           Double highestUsage) {
    }

    /** {@code estimatedFull} is PBS's own forecast of when the datastore fills up, if it has one. */
    public record Datastore(String name, long total, long used, long available, Long estimatedFull, Long lastGarbageCollection,
                            String garbageCollectionStatus, String error) {
    }

    /** A backup group: one machine or folder, with how many snapshots it has and when the newest was taken. */
    public record BackupGroup(String datastore, String type, String id, long snapshots, Long lastBackup, String owner, String comment) {
    }

    /** {@code status} is PBS's: "OK", "WARNINGS: n", or the error text; null while the task still runs. */
    public record Task(String type, String target, String user, Long started, Long ended, String status) {
    }
}
