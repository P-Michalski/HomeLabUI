package com.example.backend.domain.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

import java.time.Instant;
import java.util.Collection;
import java.util.UUID;

public interface AuditEventRepository extends JpaRepository<AuditEvent, UUID>, JpaSpecificationExecutor<AuditEvent> {
    Page<AuditEvent> findByUserIdAndCategoryInOrderByCreatedAtDesc(UUID userId, Collection<AuditCategory> categories, Pageable pageable);

    @Modifying
    @Query("DELETE FROM AuditEvent e WHERE e.createdAt < :before")
    int deleteOlderThan(Instant before);
}
