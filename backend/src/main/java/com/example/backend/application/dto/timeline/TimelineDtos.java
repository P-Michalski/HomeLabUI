package com.example.backend.application.dto.timeline;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** The event timeline: what happened in the homelab and in HomeLabUI, in one stream. */
public final class TimelineDtos {
    private TimelineDtos() {
    }

    /**
     * @param truncated whether more events happened in the range than were returned (the newest are kept)
     */
    public record Timeline(Instant from, Instant to, List<TimelineEvent> events, boolean truncated, List<Bucket> buckets) {
    }

    /** How many events fell in one slice of the range, and the worst tone among them; counted before the list is cut. */
    public record Bucket(Instant start, Instant end, long count, String tone) {
    }

    /**
     * One event.
     *
     * @param kind  PROBLEM_STARTED, PROBLEM_ENDED, PROBLEM_ACKNOWLEDGED, ACTION, UPDATE, AUTOMATION, SIGN_IN, ACCOUNT,
     *              INTEGRATION, DASHBOARD or ADMIN
     * @param tone  bad, warning, good or info
     * @param title a problem's title, or for HomeLabUI's own events the audit action (LOGIN, WIDGET_ACTION, ...)
     * @param actor who did it, for HomeLabUI's own events
     */
    public record TimelineEvent(String id, Instant time, String kind, String tone, String title, String detail, UUID integrationId,
                                String integrationName, String actor) {
    }
}
