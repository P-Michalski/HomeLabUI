package com.example.backend.domain.agents;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Map;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AgentRepository extends JpaRepository<Agent, UUID> {
    Optional<Agent> findByTokenHash(String tokenHash);

    Optional<Agent> findByEnrollmentCodeHash(String codeHash);

    Optional<Agent> findByIntegrationId(UUID integrationId);

    @EntityGraph(attributePaths = "integration")
    List<Agent> findAllByOrderByCreatedAtAsc();

    /** Agents whose packages are due for a vulnerability scan: never scanned since their inventory came, or long ago. */
    @Query("select a from Agent a where a.inventory is not null and (a.vulnerabilitiesAt is null or a.vulnerabilitiesAt < :before)")
    List<Agent> findDueForScan(Instant before);

    /** Writes only the scan, so a report or inventory stored meanwhile is kept. */
    @Modifying
    @Transactional
    @Query("update Agent a set a.vulnerabilities = :vulnerabilities, a.vulnerabilitiesAt = :at where a.id = :id")
    int saveScan(UUID id, Map<String, Object> vulnerabilities, Instant at);
}
