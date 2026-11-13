package com.example.backend.domain.integrations.widget;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

/** A dashboard a user saved as a template; widgets are stored as exported JSON. */
@Entity
@Table(name = "user_dashboard_templates")
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class UserDashboardTemplate {
    @Id
    private UUID id;

    @Column(name = "owner_id", nullable = false)
    private UUID ownerId;

    @Column(nullable = false, length = 60)
    private String name;

    @Column(length = 300)
    private String description;

    @Column(nullable = false)
    private boolean shared;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String widgets;

    @Builder.Default
    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();
}
