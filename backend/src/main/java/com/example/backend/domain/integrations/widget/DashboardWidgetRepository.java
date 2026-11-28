package com.example.backend.domain.integrations.widget;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface DashboardWidgetRepository extends JpaRepository<DashboardWidget, UUID> {
    List<DashboardWidget> findAllByDashboardId(UUID dashboardId);

    boolean existsByUserIdAndType(UUID userId, WidgetType type);
}
