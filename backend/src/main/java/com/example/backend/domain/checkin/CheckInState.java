package com.example.backend.domain.checkin;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** A user's check-in extras: unlocks already shown, the dog's room and its bowls. */
@Entity
@Table(name = "check_in_state")
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class CheckInState {
    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Builder.Default
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb", nullable = false)
    private List<String> seen = new ArrayList<>();

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> room;

    /** Bowl levels (0..1) as of the given moment; they go down with time from there. */
    @Builder.Default
    @Column(name = "food_level", nullable = false)
    private double foodLevel = 1;

    @Builder.Default
    @Column(name = "food_at", nullable = false)
    private Instant foodAt = Instant.now();

    @Builder.Default
    @Column(name = "water_level", nullable = false)
    private double waterLevel = 1;

    @Builder.Default
    @Column(name = "water_at", nullable = false)
    private Instant waterAt = Instant.now();

    /** Every reward unlocked whatever the progress (the default administrator, for trying things out). */
    @Builder.Default
    @Column(name = "unlock_all", nullable = false)
    private boolean unlockAll = false;
}
