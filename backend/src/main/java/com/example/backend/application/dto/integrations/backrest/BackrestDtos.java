package com.example.backend.application.dto.integrations.backrest;

/** Response shapes for the Backrest widgets. Repository passwords and paths of backed-up files are never included. */
public final class BackrestDtos {
    private BackrestDtos() {
    }

    /**
     * The whole instance.
     *
     * @param lastStatus SUCCESS, WARNING, ERROR, RUNNING or NONE, of the most recent backup of any plan
     */
    public record Overview(String instance, long plans, long repos, long failingPlans, Long lastBackupAt, String lastStatus,
                           Long nextBackupAt, long protectedBytes, long backups30Days, long failures30Days) {
    }

    /**
     * One backup plan.
     *
     * @param status   of its last backup: SUCCESS, WARNING, ERROR, RUNNING, CANCELLED or NONE when it never ran
     * @param schedule a cron expression, "every N hours/days", or null when it only runs by hand
     */
    public record Plan(String id, String repo, String status, Long lastBackupAt, Long lastDurationMs, Long lastBytesAdded,
                       Long nextBackupAt, String schedule, long successes30Days, long warnings30Days, long failures30Days,
                       long bytesAdded30Days) {
    }

    /** One recent backup of a plan. */
    public record Backup(String plan, String repo, long at, String status, long durationMs, long bytesAdded) {
    }
}
