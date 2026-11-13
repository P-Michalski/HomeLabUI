package com.example.backend.domain.integrations.widget;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface UserDashboardTemplateRepository extends JpaRepository<UserDashboardTemplate, UUID> {
    /** The user's own templates and every shared one. */
    @Query("SELECT t FROM UserDashboardTemplate t WHERE t.ownerId = :userId OR t.shared = true ORDER BY t.name")
    List<UserDashboardTemplate> findVisibleTo(@Param("userId") UUID userId);

    long countByOwnerId(UUID ownerId);
}
