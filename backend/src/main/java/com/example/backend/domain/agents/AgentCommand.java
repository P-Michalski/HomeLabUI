package com.example.backend.domain.agents;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;
import java.util.UUID;

/** An action sent to an agent, and what came of it. */
@Entity
@Table(name = "agent_commands")
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class AgentCommand {
    public enum Status {PENDING, SENT, DONE, FAILED, EXPIRED}

    @Id
    private UUID id;

    @Column(name = "agent_id", nullable = false)
    private UUID agentId;

    @Column(nullable = false, length = 40)
    private String action;

    @Column(length = 200)
    private String target;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 10)
    private Status status;

    @Column(columnDefinition = "TEXT")
    private String output;

    @Column(name = "requested_by", length = 100)
    private String requestedBy;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "finished_at")
    private Instant finishedAt;
}
