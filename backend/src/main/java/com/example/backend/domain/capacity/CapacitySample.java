package com.example.backend.domain.capacity;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

/** How full one storage of an integration was at one moment, in bytes. */
@Entity
@Table(name = "capacity_samples")
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class CapacitySample {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "integration_id", nullable = false)
    private UUID integrationId;

    /** Identifies the storage within its integration, such as "storage/olgierd/local-zfs". */
    @Column(nullable = false, length = 200)
    private String resource;

    @Column(nullable = false)
    private double used;

    @Column(nullable = false)
    private double total;

    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt;
}
