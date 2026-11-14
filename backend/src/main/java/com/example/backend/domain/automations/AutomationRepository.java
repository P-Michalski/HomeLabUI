package com.example.backend.domain.automations;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AutomationRepository extends JpaRepository<Automation, UUID> {
    List<Automation> findByOwnerIdOrderByCreatedAt(UUID ownerId);

    Optional<Automation> findByIdAndOwnerId(UUID id, UUID ownerId);

    List<Automation> findByEnabledTrueAndTriggerType(AutomationTrigger triggerType);

    /** Only the time of the last run, so a run never overwrites changes saved meanwhile. */
    @org.springframework.data.jpa.repository.Modifying
    @org.springframework.transaction.annotation.Transactional
    @org.springframework.data.jpa.repository.Query("UPDATE Automation a SET a.lastRunAt = :at WHERE a.id = :id")
    void markRun(UUID id, java.time.Instant at);
}
