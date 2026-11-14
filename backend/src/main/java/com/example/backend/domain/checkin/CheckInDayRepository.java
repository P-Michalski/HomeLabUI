package com.example.backend.domain.checkin;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface CheckInDayRepository extends JpaRepository<CheckInDay, CheckInDay.Key> {

    long countByUserId(UUID userId);

    boolean existsByUserIdAndDate(UUID userId, LocalDate date);

    @Query("select c.date from CheckInDay c where c.userId = :userId order by c.date desc")
    List<LocalDate> findDaysNewestFirst(@Param("userId") UUID userId);
}
