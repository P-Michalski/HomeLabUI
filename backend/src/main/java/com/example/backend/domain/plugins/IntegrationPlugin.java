package com.example.backend.domain.plugins;

import com.example.backend.domain.user.User;
import jakarta.persistence.*;
import lombok.*;

import java.time.ZonedDateTime;

/** An uploaded plugin: its JSON definition as the administrator wrote it. */
@Entity
@Table(name = "integration_plugins")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class IntegrationPlugin {
    @Id
    @Column(length = 40)
    private String id;

    @Column(nullable = false, columnDefinition = "TEXT")
    private String definition;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @Column(name = "created_at", nullable = false)
    private ZonedDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private ZonedDateTime updatedAt;
}
