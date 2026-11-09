package com.example.backend.domain.integrations.widget;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DashboardRepository extends JpaRepository<Dashboard, UUID> {
    List<Dashboard> findAllByUserIdOrderByCreatedAtAsc(UUID userId);

    Optional<Dashboard> findFirstByUserIdOrderByCreatedAtAsc(UUID userId);

    long countByUserId(UUID userId);
}
