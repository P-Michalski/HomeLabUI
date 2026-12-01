package com.example.backend.domain.agents;

import com.example.backend.domain.integrations.integration.Integration;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * A program on one host that reports its state; see agent/ in the repository and docs/agents.md.
 * Updates write only the changed columns: reports, the inventory and the vulnerability scan change separate columns
 * at the same time.
 */
@Entity
@DynamicUpdate
@Table(name = "agents")
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class Agent {
    @Id
    private UUID id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "integration_id", nullable = false, unique = true)
    private Integration integration;

    @Column(name = "enrollment_code_hash", length = 64)
    private String enrollmentCodeHash;

    @Column(name = "enrollment_expires_at")
    private Instant enrollmentExpiresAt;

    @Column(name = "token_hash", length = 64)
    private String tokenHash;

    private String hostname;
    private String os;

    @Column(length = 20)
    private String arch;

    @Column(length = 40)
    private String version;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private List<String> allowed;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> report;

    @Column(name = "last_seen_at")
    private Instant lastSeenAt;

    @Column(name = "last_address", length = 64)
    private String lastAddress;

    @Column(name = "enrolled_at")
    private Instant enrolledAt;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    /** Hardware, disks, network cards and packages, as the agent sent them (see agent/inventory.go). */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> inventory;

    @Column(name = "inventory_at")
    private Instant inventoryAt;

    /** The last vulnerability scan of the packages (OsvAnalysis.Report). */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> vulnerabilities;

    @Column(name = "vulnerabilities_at")
    private Instant vulnerabilitiesAt;
}
