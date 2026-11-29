package com.example.backend.domain.agents;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AgentRepository extends JpaRepository<Agent, UUID> {
    Optional<Agent> findByTokenHash(String tokenHash);

    Optional<Agent> findByEnrollmentCodeHash(String codeHash);

    Optional<Agent> findByIntegrationId(UUID integrationId);

    @EntityGraph(attributePaths = "integration")
    List<Agent> findAllByOrderByCreatedAtAsc();
}
