package com.example.backend.domain.integrations.metrics;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

/** One number recorded from an integration at one moment, such as its CPU use. */
@Entity
@Table(name = "metric_samples")
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class MetricSample {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "integration_id", nullable = false)
    private UUID integrationId;

    @Column(nullable = false, length = 64)
    private String metric;

    @Column(nullable = false)
    private double value;

    @Column(name = "recorded_at", nullable = false)
    private Instant recordedAt;
}
