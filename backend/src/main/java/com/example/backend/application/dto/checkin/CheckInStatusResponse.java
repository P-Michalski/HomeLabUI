package com.example.backend.application.dto.checkin;

import java.time.LocalDate;
import java.util.Map;

/**
 * Where the user stands with check-ins. The current streak counts days in a row up to today, or up to
 * yesterday while today's check-in is still open.
 */
public record CheckInStatusResponse(
        boolean checkedInToday,
        int currentStreak,
        int longestStreak,
        long totalDays,
        LocalDate lastCheckIn,
        Map<String, Object> companion
) {
}
