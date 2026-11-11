package com.example.backend.domain.integrations.metrics;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface MetricSampleRepository extends JpaRepository<MetricSample, Long> {
    List<MetricSample> findByIntegrationIdAndRecordedAtAfterOrderByRecordedAtAsc(UUID integrationId, Instant after);

    @Transactional
    @Modifying
    @Query("delete from MetricSample sample where sample.recordedAt < :before")
    int deleteRecordedBefore(@Param("before") Instant before);
}
