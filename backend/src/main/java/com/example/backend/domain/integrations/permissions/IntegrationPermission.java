package com.example.backend.domain.integrations.permissions;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.user.User;
import jakarta.persistence.*;
import lombok.*;

import java.util.UUID;

@Entity
@Table(name = "integration_permissions", uniqueConstraints = {
        @UniqueConstraint(columnNames = {"user_id", "integration_id"})
})
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class IntegrationPermission {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "integration_id", nullable = false)
    private Integration integration;

    @Column(name = "can_read", nullable = false)
    @Builder.Default
    private boolean canRead = true;

    @Column(name = "can_execute", nullable = false)
    @Builder.Default
    private boolean canExecute = false;
}
