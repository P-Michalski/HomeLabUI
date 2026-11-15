package com.example.backend.domain.capacity;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface CapacitySampleRepository extends JpaRepository<CapacitySample, Long> {
    List<CapacitySample> findByIntegrationIdInAndRecordedAtAfterOrderByRecordedAt(Collection<UUID> integrationIds, Instant after);

    @Modifying
    @Transactional
    @Query("delete from CapacitySample s where s.recordedAt < :before")
    int deleteRecordedBefore(@Param("before") Instant before);
}
