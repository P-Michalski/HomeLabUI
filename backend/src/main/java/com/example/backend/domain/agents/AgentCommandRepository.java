package com.example.backend.domain.agents;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface AgentCommandRepository extends JpaRepository<AgentCommand, UUID> {
    List<AgentCommand> findByAgentIdAndStatusOrderByCreatedAtAsc(UUID agentId, AgentCommand.Status status);

    List<AgentCommand> findTop20ByAgentIdOrderByCreatedAtDesc(UUID agentId);

    /** Commands the agent never picked up or never answered are given up after a while. */
    @Modifying
    @Query("update AgentCommand c set c.status = 'EXPIRED', c.finishedAt = :now, c.output = 'The agent did not answer in time.' "
            + "where c.status in ('PENDING', 'SENT') and c.createdAt < :before")
    int expireOlderThan(Instant before, Instant now);

    @Modifying
    @Query("delete from AgentCommand c where c.createdAt < :before")
    int deleteOlderThan(Instant before);
}
