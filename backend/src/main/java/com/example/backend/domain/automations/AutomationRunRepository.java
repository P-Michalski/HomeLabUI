package com.example.backend.domain.automations;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.UUID;

public interface AutomationRunRepository extends JpaRepository<AutomationRun, UUID> {
    List<AutomationRun> findByAutomationIdOrderByStartedAtDesc(UUID automationId, Pageable pageable);

    /** Keeps the newest runs of an automation and deletes the rest. */
    @Modifying
    @org.springframework.transaction.annotation.Transactional
    @Query(value = "DELETE FROM automation_runs WHERE automation_id = :automationId AND id NOT IN "
            + "(SELECT id FROM automation_runs WHERE automation_id = :automationId ORDER BY started_at DESC LIMIT :keep)", nativeQuery = true)
    int trim(UUID automationId, int keep);
}
