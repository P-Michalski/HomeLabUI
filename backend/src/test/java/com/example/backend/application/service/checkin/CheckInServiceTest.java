package com.example.backend.application.service.checkin;

import com.example.backend.application.dto.checkin.CheckInStatusResponse;
import com.example.backend.domain.checkin.CheckInCompanionRepository;
import com.example.backend.domain.checkin.CheckInDay;
import com.example.backend.domain.checkin.CheckInDayRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import java.util.TreeSet;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class CheckInServiceTest {
    private static final UUID USER = UUID.randomUUID();
    private static final LocalDate TODAY = LocalDate.parse("2026-11-14");

    private final TreeSet<LocalDate> days = new TreeSet<>();
    private CheckInDayRepository dayRepository;
    private CheckInService service;

    @BeforeEach
    void setUp() {
        dayRepository = mock(CheckInDayRepository.class);
        CheckInCompanionRepository companionRepository = mock(CheckInCompanionRepository.class);
        when(companionRepository.findById(USER)).thenReturn(Optional.empty());
        when(dayRepository.findDaysNewestFirst(USER)).thenAnswer(call -> days.stream().sorted(Comparator.reverseOrder()).toList());
        when(dayRepository.existsByUserIdAndDate(eq(USER), any())).thenAnswer(call -> days.contains(call.<LocalDate>getArgument(1)));
        when(dayRepository.save(any())).thenAnswer(call -> {
            days.add(call.<CheckInDay>getArgument(0).getDate());
            return call.getArgument(0);
        });
        Clock clock = Clock.fixed(Instant.parse("2026-11-14T12:00:00Z"), ZoneOffset.UTC);
        service = new CheckInService(dayRepository, companionRepository, clock);
    }

    @Test
    void streakCountsDaysInARowUpToToday() {
        days.addAll(List.of(TODAY.minusDays(5), TODAY.minusDays(2), TODAY.minusDays(1), TODAY));
        CheckInStatusResponse status = service.status(USER, TODAY);
        assertTrue(status.checkedInToday());
        assertEquals(3, status.currentStreak());
        assertEquals(3, status.longestStreak());
        assertEquals(4, status.totalDays());
    }

    @Test
    void streakSurvivesUntilTheEndOfTodayButNotAMissedDay() {
        days.addAll(List.of(TODAY.minusDays(2), TODAY.minusDays(1)));
        assertEquals(2, service.status(USER, TODAY).currentStreak());
        assertFalse(service.status(USER, TODAY).checkedInToday());

        days.clear();
        days.addAll(List.of(TODAY.minusDays(3), TODAY.minusDays(2)));
        CheckInStatusResponse status = service.status(USER, TODAY);
        assertEquals(0, status.currentStreak());
        assertEquals(2, status.longestStreak());
    }

    @Test
    void checkingInTwiceOnOneDayCountsOnce() {
        service.checkIn(USER, TODAY);
        CheckInStatusResponse status = service.checkIn(USER, TODAY);
        assertEquals(1, status.totalDays());
        assertEquals(1, status.currentStreak());
        verify(dayRepository, times(1)).save(any());
    }

    @Test
    void acceptsTheUsersOwnDateAcrossTimeZonesButNotOtherDays() {
        assertDoesNotThrow(() -> service.checkIn(USER, TODAY.plusDays(1)));
        assertDoesNotThrow(() -> service.checkIn(USER, TODAY.minusDays(1)));
        assertThrows(IllegalStateException.class, () -> service.checkIn(USER, TODAY.plusDays(2)));
        assertThrows(IllegalStateException.class, () -> service.checkIn(USER, TODAY.minusDays(2)));
    }
}
