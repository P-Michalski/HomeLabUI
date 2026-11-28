package com.example.backend.application.dto.integrations.healthchecks;

import java.util.List;

/** Response shapes for the Healthchecks widgets. Ping URLs and check UUIDs are never included: they let anyone ping. */
public final class HealthchecksDtos {
    private HealthchecksDtos() {
    }

    public record Overview(long checks, long up, long late, long down, long paused, long waiting, long running) {
    }

    /**
     * One check.
     *
     * @param id         an identifier that cannot be turned back into the check's ping address
     * @param status     Healthchecks' own: new, up, grace (late), down or paused
     * @param period     seconds between pings, for checks without a cron schedule
     * @param schedule   the cron expression, for checks with one
     * @param canControl whether the integration's API key may pause and resume checks (a read-only key may not)
     */
    public record Check(String id, String name, String description, List<String> tags, String status, boolean running,
                        Long lastPing, Long nextPing, Long period, String schedule, String timeZone, long grace, long pings,
                        boolean canControl) {
    }
}
