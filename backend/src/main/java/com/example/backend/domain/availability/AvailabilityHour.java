package com.example.backend.domain.availability;

import jakarta.persistence.*;
import lombok.*;

import java.io.Serializable;
import java.time.Instant;
import java.util.UUID;

/** How often one integration answered during one hour, and how fast. */
@Entity
@Table(name = "availability_hourly")
@IdClass(AvailabilityHour.Key.class)
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class AvailabilityHour {
    @Id
    @Column(name = "integration_id")
    private UUID integrationId;

    /** The start of the hour, in UTC. */
    @Id
    @Column(name = "hour")
    private Instant hour;

    @Column(nullable = false)
    private int checks;

    @Column(nullable = false)
    private int failures;

    @Column(name = "total_response_ms", nullable = false)
    private long totalResponseMs;

    /** Why the last failed check in this hour failed (AUTH, UNREACHABLE, ...). */
    @Column(name = "last_reason", length = 32)
    private String lastReason;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @EqualsAndHashCode
    public static class Key implements Serializable {
        private UUID integrationId;
        private Instant hour;
    }
}
