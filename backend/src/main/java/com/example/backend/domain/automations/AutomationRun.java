package com.example.backend.domain.automations;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.Instant;
import java.util.UUID;

/** One run of an automation: why it ran and how each action went. */
@Entity
@Table(name = "automation_runs")
@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AutomationRun {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "automation_id", nullable = false)
    private UUID automationId;

    @Column(name = "started_at", nullable = false)
    private Instant startedAt;

    @Column(nullable = false, length = 300)
    private String reason;

    @Column(nullable = false)
    private boolean success;

    @Column(length = 2000)
    private String details;
}
