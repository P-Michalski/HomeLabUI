package com.example.backend.application.service.checkin;

import com.example.backend.domain.integrations.widget.DashboardWidgetRepository;
import com.example.backend.domain.integrations.widget.WidgetType;

import com.example.backend.application.dto.checkin.CheckInStatusResponse;
import com.example.backend.application.dto.checkin.CheckInStatusResponse.AchievementView;
import com.example.backend.application.dto.checkin.CheckInStatusResponse.BowlsView;
import com.example.backend.application.dto.checkin.CheckInStatusResponse.RewardView;
import com.example.backend.domain.checkin.CheckInCompanion;
import com.example.backend.domain.checkin.CheckInCompanionRepository;
import com.example.backend.domain.checkin.CheckInDay;
import com.example.backend.domain.checkin.CheckInDayRepository;
import com.example.backend.domain.checkin.CheckInState;
import com.example.backend.domain.checkin.CheckInStateRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class CheckInService {
    private final CheckInDayRepository dayRepository;
    private final CheckInCompanionRepository companionRepository;
    private final CheckInStateRepository stateRepository;
    private final CheckInCatalog catalog;
    private final CheckInValidator validator;
    private final Clock clock;
    private final DashboardWidgetRepository widgetRepository;

    @Autowired
    public CheckInService(CheckInDayRepository dayRepository, CheckInCompanionRepository companionRepository,
                          CheckInStateRepository stateRepository, CheckInCatalog catalog, CheckInValidator validator,
                          DashboardWidgetRepository widgetRepository) {
        this(dayRepository, companionRepository, stateRepository, catalog, validator, Clock.systemUTC(), widgetRepository);
    }

    /** For tests, which need a fixed date. */
    CheckInService(CheckInDayRepository dayRepository, CheckInCompanionRepository companionRepository,
                   CheckInStateRepository stateRepository, CheckInCatalog catalog, CheckInValidator validator, Clock clock,
                   DashboardWidgetRepository widgetRepository) {
        this.dayRepository = dayRepository;
        this.companionRepository = companionRepository;
        this.stateRepository = stateRepository;
        this.catalog = catalog;
        this.validator = validator;
        this.clock = clock;
        this.widgetRepository = widgetRepository;
    }

    @Transactional(readOnly = true)
    public CheckInStatusResponse status(UUID userId, LocalDate today) {
        LocalDate day = verifiedToday(today);
        List<LocalDate> days = dayRepository.findDaysNewestFirst(userId);
        Map<String, Object> companion = companionRepository.findById(userId).map(CheckInCompanion::getConfig).orElse(null);
        CheckInState state = stateRepository.findById(userId).orElseGet(() -> CheckInState.builder().userId(userId).build());

        int current = currentStreak(days, day);
        int longest = Math.max(longestStreak(days), current);
        long total = days.size();
        Set<String> seen = new LinkedHashSet<>(state.getSeen());
        List<AchievementView> achievements = new ArrayList<>();
        for (CheckInCatalog.AchievementDef def : catalog.achievements()) {
            boolean unlocked = state.isUnlockAll() || reached(def, total, longest);
            achievements.add(new AchievementView(def.id(), def.kind(), def.threshold(),
                    def.rewards().stream().map(r -> new RewardView(r.type(), r.id())).toList(), unlocked, seen.contains(def.id())));
        }
        return new CheckInStatusResponse(
                !days.isEmpty() && days.get(0).equals(day),
                current,
                longest,
                total,
                days.isEmpty() ? null : days.get(0),
                companion,
                state.getRoom(),
                bowls(state),
                achievements,
                List.copyOf(unlocked(userId, total, longest, state.isUnlockAll())),
                state.isUnlockAll(),
                widgetRepository.existsByUserIdAndType(userId, WidgetType.CHECK_IN)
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

    /** Saves the dog after checking every value, and that the toy and accessories it uses are unlocked. */
    @Transactional
    public Map<String, Object> saveCompanion(UUID userId, Map<String, Object> config) {
        Map<String, Object> clean = validator.companion(config, unlockedNow(userId));
        CheckInCompanion companion = companionRepository.findById(userId)
                .orElseGet(() -> CheckInCompanion.builder().userId(userId).build());
        companion.setConfig(new HashMap<>(clean));
        return companionRepository.save(companion).getConfig();
    }

    /** Saves the room after checking every value, and that its floor, walls, decorations and bowls are unlocked. */
    @Transactional
    public Map<String, Object> saveRoom(UUID userId, Map<String, Object> room) {
        Map<String, Object> clean = validator.room(room, unlockedNow(userId));
        CheckInState state = state(userId);
        state.setRoom(new HashMap<>(clean));
        return stateRepository.save(state).getRoom();
    }

    /** Remembers unlocks the user has seen; only achievements that exist and are reached count. */
    @Transactional
    public List<String> markSeen(UUID userId, List<String> ids) {
        Set<String> reached = new LinkedHashSet<>();
        long total = dayRepository.countByUserId(userId);
        int longest = longestStreak(dayRepository.findDaysNewestFirst(userId));
        CheckInState state = state(userId);
        for (CheckInCatalog.AchievementDef def : catalog.achievements()) {
            if (state.isUnlockAll() || reached(def, total, longest)) reached.add(def.id());
        }
        for (String id : ids) {
            if (!reached.contains(id)) throw new IllegalStateException("Achievement not reached: " + id);
        }
        Set<String> seen = new LinkedHashSet<>(state.getSeen());
        seen.addAll(ids);
        state.setSeen(new ArrayList<>(seen));
        return stateRepository.save(state).getSeen();
    }

    /** Fills a bowl ("food" or "water") to the top. */
    @Transactional
    public BowlsView refill(UUID userId, String bowl) {
        CheckInState state = state(userId);
        Instant now = clock.instant();
        switch (bowl) {
            case "food" -> {
                state.setFoodLevel(1);
                state.setFoodAt(now);
            }
            case "water" -> {
                state.setWaterLevel(1);
                state.setWaterAt(now);
            }
            default -> throw new IllegalStateException("Unknown bowl: " + bowl);
        }
        return bowls(stateRepository.save(state));
    }

    /** Unlocks every reward for a user whatever their progress (the default administrator, for testing). */
    @Transactional
    public void unlockEverything(UUID userId) {
        CheckInState state = state(userId);
        state.setUnlockAll(true);
        stateRepository.save(state);
    }

    private CheckInState state(UUID userId) {
        return stateRepository.findById(userId).orElseGet(() -> CheckInState.builder().userId(userId).build());
    }

    private Set<String> unlockedNow(UUID userId) {
        long total = dayRepository.countByUserId(userId);
        List<LocalDate> days = dayRepository.findDaysNewestFirst(userId);
        boolean all = stateRepository.findById(userId).map(CheckInState::isUnlockAll).orElse(false);
        return unlocked(userId, total, longestStreak(days), all);
    }

    private Set<String> unlocked(UUID userId, long total, int longest, boolean all) {
        Set<String> unlocked = new LinkedHashSet<>();
        for (CheckInCatalog.AchievementDef def : catalog.achievements()) {
            if (all || reached(def, total, longest)) def.rewards().forEach(r -> unlocked.add(r.id()));
        }
        return unlocked;
    }

    /** Rewards for days in a row use the best streak ever, so a broken streak keeps what it earned. */
    private static boolean reached(CheckInCatalog.AchievementDef def, long total, int longest) {
        return ("total".equals(def.kind()) ? total : longest) >= def.threshold();
    }

    private BowlsView bowls(CheckInState state) {
        Map<String, Double> rates = catalog.data().bowlRates();
        Instant now = clock.instant();
        return new BowlsView(level(state.getFoodLevel(), state.getFoodAt(), rates.get("food"), now),
                level(state.getWaterLevel(), state.getWaterAt(), rates.get("water"), now));
    }

    private static double level(double level, Instant at, double perHour, Instant now) {
        double hours = Math.max(0, Duration.between(at, now).toSeconds() / 3600.0);
        return Math.max(0, Math.min(1, level - hours * perHour));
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
