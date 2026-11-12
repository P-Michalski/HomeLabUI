package com.example.backend.domain.availability;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface AvailabilityHourRepository extends JpaRepository<AvailabilityHour, AvailabilityHour.Key> {

    /** Adds one check to its hour, creating the hour on its first check. */
    @Modifying
    @Transactional
    @Query(value = """
            INSERT INTO availability_hourly (integration_id, hour, checks, failures, total_response_ms, last_reason)
            VALUES (:integrationId, :hour, 1, :failures, :responseMs, :reason)
            ON CONFLICT (integration_id, hour) DO UPDATE SET
                checks = availability_hourly.checks + 1,
                failures = availability_hourly.failures + EXCLUDED.failures,
                total_response_ms = availability_hourly.total_response_ms + EXCLUDED.total_response_ms,
                last_reason = COALESCE(EXCLUDED.last_reason, availability_hourly.last_reason)
            """, nativeQuery = true)
    void record(@Param("integrationId") UUID integrationId, @Param("hour") Instant hour, @Param("failures") int failures,
                @Param("responseMs") long responseMs, @Param("reason") String reason);

    List<AvailabilityHour> findByIntegrationIdInAndHourGreaterThanEqualOrderByHour(Collection<UUID> integrationIds, Instant from);

    @Modifying
    @Transactional
    @Query("DELETE FROM AvailabilityHour a WHERE a.hour < :before")
    int deleteBefore(@Param("before") Instant before);
}
