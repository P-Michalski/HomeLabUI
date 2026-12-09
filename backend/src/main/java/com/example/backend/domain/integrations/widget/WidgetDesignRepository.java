package com.example.backend.domain.integrations.widget;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface WidgetDesignRepository extends JpaRepository<WidgetDesign, UUID> {
    /** The user's own designs and every shared one, the latest first. */
    @Query("SELECT d FROM WidgetDesign d WHERE d.ownerId = :userId OR d.shared = true ORDER BY d.updatedAt DESC")
    List<WidgetDesign> findVisibleTo(@Param("userId") UUID userId);

    long countByOwnerId(UUID ownerId);
}
