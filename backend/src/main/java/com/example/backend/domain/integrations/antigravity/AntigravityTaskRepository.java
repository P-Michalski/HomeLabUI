package com.example.backend.domain.integrations.antigravity;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AntigravityTaskRepository extends JpaRepository<AntigravityTask, UUID> {
    List<AntigravityTask> findTop100ByIntegrationIdOrderByCreatedAtDesc(UUID integrationId);

    Optional<AntigravityTask> findByIdAndIntegrationId(UUID id, UUID integrationId);
}
