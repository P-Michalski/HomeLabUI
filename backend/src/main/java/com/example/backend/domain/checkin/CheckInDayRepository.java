package com.example.backend.domain.checkin;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface CheckInDayRepository extends JpaRepository<CheckInDay, CheckInDay.Key> {

    long countByUserId(UUID userId);

    boolean existsByUserIdAndDay(UUID userId, LocalDate day);

    @Query("select c.day from CheckInDay c where c.userId = :userId order by c.day desc")
    List<LocalDate> findDaysNewestFirst(@Param("userId") UUID userId);
}
