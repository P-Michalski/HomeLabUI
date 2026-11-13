package com.example.backend.domain.problems;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

/**
 * Something an integration reported as wrong, tracked from the first time it was seen until it stopped.
 * While it is open (resolvedAt null) it can be acknowledged, which hides it from the problem count without
 * forgetting it. A problem that stops and comes back later is a new row.
 */
@Entity
@Table(name = "problems")
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class Problem {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private UUID userId;

    /** Identifies the same problem across checks: integration, source and title. */
    @Column(nullable = false, length = 600)
    private String fingerprint;

    @Column(name = "integration_id")
    private UUID integrationId;

    @Column(name = "integration_name", nullable = false, length = 100)
    private String integrationName;

    /** The widget type it was read from, or UNREACHABLE when the integration could not be checked. */
    @Column(nullable = false, length = 64)
    private String source;

    @Column(nullable = false, length = 16)
    private String severity;

    @Column(nullable = false, length = 500)
    private String title;

    @Column(length = 1000)
    private String detail;

    @Column(name = "first_seen", nullable = false)
    private Instant firstSeen;

    @Column(name = "last_seen", nullable = false)
    private Instant lastSeen;

    @Column(name = "acknowledged_at")
    private Instant acknowledgedAt;

    @Column(name = "resolved_at")
    private Instant resolvedAt;

    /** When the problem was considered for a notification (sent, or below the user's threshold). */
    @Column(name = "notified_at")
    private Instant notifiedAt;

    /** When the end of a notified problem was announced. */
    @Column(name = "resolved_notified_at")
    private Instant resolvedNotifiedAt;
}
