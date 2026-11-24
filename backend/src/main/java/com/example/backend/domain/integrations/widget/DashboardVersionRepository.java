package com.example.backend.domain.integrations.widget;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface DashboardVersionRepository extends JpaRepository<DashboardVersion, UUID> {
    List<DashboardVersion> findByDashboardIdOrderByCreatedAtDesc(UUID dashboardId);

    Optional<DashboardVersion> findFirstByDashboardIdOrderByCreatedAtDesc(UUID dashboardId);

    Optional<DashboardVersion> findByIdAndDashboardId(UUID id, UUID dashboardId);
}
