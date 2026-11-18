package com.example.backend.domain.user;

import jakarta.persistence.*;
import lombok.*;

import java.time.ZonedDateTime;
import java.util.UUID;

/**
 * A one-time link that lets someone make an account, with the role the administrator picked. Optionally tied to an
 * e-mail address. Only the SHA-256 of the token is stored.
 */
@Entity
@Table(name = "invitations")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Invitation {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    private String tokenHash;

    @Column(length = 100)
    private String email;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Role role;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @Column(name = "created_at", nullable = false)
    private ZonedDateTime createdAt;

    @Column(name = "expires_at", nullable = false)
    private ZonedDateTime expiresAt;

    @Column(name = "used_at")
    private ZonedDateTime usedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "used_by")
    private User usedBy;

    @Column(name = "revoked_at")
    private ZonedDateTime revokedAt;

    public enum Status {PENDING, USED, EXPIRED, REVOKED}

    public Status status(ZonedDateTime now) {
        if (usedAt != null) return Status.USED;
        if (revokedAt != null) return Status.REVOKED;
        if (!expiresAt.isAfter(now)) return Status.EXPIRED;
        return Status.PENDING;
    }
}
