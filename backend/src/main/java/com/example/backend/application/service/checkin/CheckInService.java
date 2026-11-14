package com.example.backend.application.service.checkin;

import com.example.backend.application.dto.checkin.CheckInStatusResponse;
import com.example.backend.domain.checkin.CheckInCompanion;
import com.example.backend.domain.checkin.CheckInCompanionRepository;
import com.example.backend.domain.checkin.CheckInDay;
import com.example.backend.domain.checkin.CheckInDayRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class CheckInService {
    /** A dog's look is a few dozen small values; anything much bigger is not one. */
    private static final int MAX_COMPANION_ENTRIES = 64;

    private final CheckInDayRepository dayRepository;
    private final CheckInCompanionRepository companionRepository;
    private final Clock clock;

    @Autowired
    public CheckInService(CheckInDayRepository dayRepository, CheckInCompanionRepository companionRepository) {
        this(dayRepository, companionRepository, Clock.systemUTC());
    }

    /** For tests, which need a fixed date. */
    CheckInService(CheckInDayRepository dayRepository, CheckInCompanionRepository companionRepository, Clock clock) {
        this.dayRepository = dayRepository;
        this.companionRepository = companionRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public CheckInStatusResponse status(UUID userId, LocalDate today) {
        LocalDate day = verifiedToday(today);
        List<LocalDate> days = dayRepository.findDaysNewestFirst(userId);
        Map<String, Object> companion = companionRepository.findById(userId)
                .map(CheckInCompanion::getConfig)
                .orElse(null);
        return new CheckInStatusResponse(
                !days.isEmpty() && days.get(0).equals(day),
                currentStreak(days, day),
                longestStreak(days),
                days.size(),
                days.isEmpty() ? null : days.get(0),
                companion
        );
    }

    /** Checking in twice on the same day changes nothing, so a double click or a second tab is harmless. */
    @Transactional
    public CheckInStatusResponse checkIn(UUID userId, LocalDate today) {
        LocalDate day = verifiedToday(today);
        if (!dayRepository.existsByUserIdAndDate(userId, day)) {
            dayRepository.save(CheckInDay.builder().userId(userId).date(day).build());
        }
        return status(userId, day);
    }

    @Transactional
    public Map<String, Object> saveCompanion(UUID userId, Map<String, Object> config) {
        if (config == null || config.isEmpty() || config.size() > MAX_COMPANION_ENTRIES) {
            throw new IllegalStateException("The dog's settings are missing or too large.");
        }
        CheckInCompanion companion = companionRepository.findById(userId)
                .orElseGet(() -> CheckInCompanion.builder().userId(userId).build());
        companion.setConfig(new HashMap<>(config));
        return companionRepository.save(companion).getConfig();
    }

    /**
     * The browser says which day it is for the user. Across all time zones that is at most one day away from
     * the server's UTC date; anything further would let a check-in be made for another day.
     */
    private LocalDate verifiedToday(LocalDate today) {
        LocalDate utc = LocalDate.now(clock);
        if (today == null || today.isBefore(utc.minusDays(1)) || today.isAfter(utc.plusDays(1))) {
            throw new IllegalStateException("The date of the check-in must be today.");
        }
        return today;
    }

    /** Days in a row ending today, or ending yesterday when today is still open. */
    static int currentStreak(List<LocalDate> newestFirst, LocalDate today) {
        if (newestFirst.isEmpty()) {
            return 0;
        }
        LocalDate expected = newestFirst.get(0);
        if (expected.isBefore(today.minusDays(1)) || expected.isAfter(today)) {
            return 0;
        }
        int streak = 0;
        for (LocalDate day : newestFirst) {
            if (!day.equals(expected)) {
                break;
            }
            streak++;
            expected = expected.minusDays(1);
        }
        return streak;
    }

    static int longestStreak(List<LocalDate> newestFirst) {
        int longest = 0;
        int run = 0;
        LocalDate previous = null;
        for (LocalDate day : newestFirst) {
            run = previous != null && day.equals(previous.minusDays(1)) ? run + 1 : 1;
            longest = Math.max(longest, run);
            previous = day;
        }
        return longest;
    }
}
