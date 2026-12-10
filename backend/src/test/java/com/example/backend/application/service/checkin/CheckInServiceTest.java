package com.example.backend.application.service.checkin;

import com.example.backend.application.dto.checkin.CheckInStatusResponse;
import com.example.backend.domain.checkin.CheckInCompanionRepository;
import com.example.backend.domain.checkin.CheckInDay;
import com.example.backend.domain.checkin.CheckInDayRepository;
import com.example.backend.domain.checkin.CheckInState;
import com.example.backend.domain.checkin.CheckInStateRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.example.backend.domain.integrations.widget.DashboardWidgetRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
    private final Map<UUID, CheckInState> states = new HashMap<>();

    @BeforeEach
    void setUp() {
        dayRepository = mock(CheckInDayRepository.class);
        CheckInCompanionRepository companionRepository = mock(CheckInCompanionRepository.class);
        when(companionRepository.findById(USER)).thenReturn(Optional.empty());
        when(companionRepository.save(any())).thenAnswer(call -> call.getArgument(0));
        when(dayRepository.countByUserId(USER)).thenAnswer(call -> (long) days.size());
        when(dayRepository.findDaysNewestFirst(USER)).thenAnswer(call -> days.stream().sorted(Comparator.reverseOrder()).toList());
        when(dayRepository.existsByUserIdAndDate(eq(USER), any())).thenAnswer(call -> days.contains(call.<LocalDate>getArgument(1)));
        when(dayRepository.save(any())).thenAnswer(call -> {
            days.add(call.<CheckInDay>getArgument(0).getDate());
            return call.getArgument(0);
        });
        Clock clock = Clock.fixed(Instant.parse("2026-11-14T12:00:00Z"), ZoneOffset.UTC);
        CheckInStateRepository stateRepository = mock(CheckInStateRepository.class);
        when(stateRepository.findById(any())).thenAnswer(call -> Optional.ofNullable(states.get(call.<UUID>getArgument(0))));
        when(stateRepository.save(any())).thenAnswer(call -> {
            CheckInState state = call.getArgument(0);
            states.put(state.getUserId(), state);
            return state;
        });
        CheckInCatalog catalog = new CheckInCatalog();
        service = new CheckInService(dayRepository, companionRepository, stateRepository, catalog, new CheckInValidator(catalog), clock,
                mock(DashboardWidgetRepository.class));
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

    @Test
    void unlocksRewardsByTotalDaysAndBestStreak() {
        days.addAll(List.of(TODAY.minusDays(10), TODAY.minusDays(2), TODAY.minusDays(1), TODAY));
        CheckInStatusResponse status = service.status(USER, TODAY);
        assertTrue(status.unlockedRewards().contains("partyHat"));   // 1 day in total
        assertTrue(status.unlockedRewards().contains("goldenBone")); // 3 days in total
        assertTrue(status.unlockedRewards().contains("medal"));      // 3 days in a row
        assertFalse(status.unlockedRewards().contains("sunglasses"));// 5 days in total
        assertFalse(status.unlockAll());
    }

    @Test
    void keepsWhereTheDogLivesAndRefusesUnknownPlaces() {
        Map<String, Object> dog = dog();
        dog.put("mode", "mixed");
        assertEquals("mixed", service.saveCompanion(USER, dog).get("mode"));
        dog.put("mode", "everywhere");
        assertThrows(IllegalStateException.class, () -> service.saveCompanion(USER, dog));
    }

    @Test
    void keepsTheToySizeAndRefusesUnknownSizes() {
        Map<String, Object> dog = dog();
        dog.put("toySize", "small");
        assertEquals("small", service.saveCompanion(USER, dog).get("toySize"));
        dog.put("toySize", "huge");
        assertThrows(IllegalStateException.class, () -> service.saveCompanion(USER, dog));
    }

    @Test
    void refusesLockedRewardsAndUnknownValues() {
        Map<String, Object> dog = dog();
        dog.put("toy", "goldTrophy");
        assertThrows(IllegalStateException.class, () -> service.saveCompanion(USER, dog));
        dog.put("toy", "tennis");
        dog.put("gear", Map.of("head", "crown"));
        assertThrows(IllegalStateException.class, () -> service.saveCompanion(USER, dog));
        dog.put("gear", Map.of());
        dog.put("breed", "wolf");
        assertThrows(IllegalStateException.class, () -> service.saveCompanion(USER, dog));
        dog.put("breed", "labrador");
        dog.put("look", Map.of("legLength", 9));
        assertThrows(IllegalStateException.class, () -> service.saveCompanion(USER, dog));
        dog.put("look", Map.of("legLength", 1.2, "ears", "pointy"));
        dog.put("colors", Map.of("base", "red"));
        assertThrows(IllegalStateException.class, () -> service.saveCompanion(USER, dog));
        dog.put("style", "oil-painting");
        dog.put("colors", Map.of());
        assertThrows(IllegalStateException.class, () -> service.saveCompanion(USER, dog));
        dog.put("style", "toon");
        dog.put("colors", Map.of("base", "#AABBCC", "pattern", Map.of("type", "brindle", "color", "#000000", "density", 1, "size", 1)));
        Map<String, Object> saved = service.saveCompanion(USER, dog);
        assertEquals("#aabbcc", ((Map<?, ?>) saved.get("colors")).get("base"));
    }

    @Test
    void theDefaultAdministratorHasEverythingUnlocked() {
        service.unlockEverything(USER);
        Map<String, Object> dog = dog();
        dog.put("toy", "goldTrophy");
        dog.put("gear", Map.of("head", "crown", "eyes", "sunglasses"));
        assertDoesNotThrow(() -> service.saveCompanion(USER, dog));
        CheckInStatusResponse status = service.status(USER, TODAY);
        assertTrue(status.unlockAll());
        assertTrue(status.achievements().stream().allMatch(CheckInStatusResponse.AchievementView::unlocked));
        assertDoesNotThrow(() -> service.markSeen(USER, List.of("streak-100")));
    }

    @Test
    void roomUsesOnlyUnlockedItems() {
        Map<String, Object> room = new HashMap<>(Map.of(
                "floor", Map.of("style", "wood", "color", "#c08a55"),
                "wall", Map.of("style", "paint", "color", "#e9e4f5"),
                "decorations", List.of(Map.of("id", "plant", "x", 0.2, "y", 0.8, "s", 1)),
                "bowls", Map.of("style", "classic", "food", 0.6, "water", 0.7)));
        assertDoesNotThrow(() -> service.saveRoom(USER, room));
        room.put("decorations", List.of(Map.of("id", "aquarium", "x", 0.2, "y", 0.8, "s", 1)));
        assertThrows(IllegalStateException.class, () -> service.saveRoom(USER, room));
        room.put("decorations", List.of(Map.of("id", "plant", "x", 1.5, "y", 0.8, "s", 1)));
        assertThrows(IllegalStateException.class, () -> service.saveRoom(USER, room));
    }

    @Test
    void seenOnlyAcceptsReachedAchievementsAndBowlsEmptyOverTime() {
        days.add(TODAY);
        assertEquals(List.of("total-1"), service.markSeen(USER, List.of("total-1")));
        assertThrows(IllegalStateException.class, () -> service.markSeen(USER, List.of("total-365")));
        assertThrows(IllegalStateException.class, () -> service.markSeen(USER, List.of("nope")));

        states.put(USER, CheckInState.builder().userId(USER).foodAt(Instant.parse("2026-11-13T12:00:00Z"))
                .waterAt(Instant.parse("2026-11-14T12:00:00Z")).build());
        CheckInStatusResponse status = service.status(USER, TODAY);
        assertTrue(status.bowls().food() < 0.6);
        assertEquals(1.0, status.bowls().water(), 1e-6);
        assertEquals(1.0, service.refill(USER, "food").food(), 1e-6);
    }

    private static Map<String, Object> dog() {
        return new HashMap<>(Map.of("v", 1, "name", "Burek", "breed", "labrador", "coat", "yellow", "look", Map.of(),
                "colors", Map.of(), "toy", "tennis", "gear", Map.of()));
    }
}
