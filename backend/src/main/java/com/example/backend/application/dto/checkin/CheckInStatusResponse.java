package com.example.backend.application.dto.checkin;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

/**
 * Where the user stands with check-ins. The current streak counts days in a row up to today, or up to
 * yesterday while today's check-in is still open. Achievements and unlocked rewards are worked out here, so the
 * app only shows what the server decided.
 */
public record CheckInStatusResponse(
        boolean checkedInToday,
        int currentStreak,
        int longestStreak,
        long totalDays,
        LocalDate lastCheckIn,
        Map<String, Object> companion,
        Map<String, Object> room,
        BowlsView bowls,
        List<AchievementView> achievements,
        List<String> unlockedRewards,
        boolean unlockAll,
        /* Whether the check-in widget is on one of the user's dashboards (the dog can then walk the whole app). */
        boolean onDashboard
) {
    public record RewardView(String type, String id) {
    }

    public record AchievementView(String id, String kind, int threshold, List<RewardView> rewards, boolean unlocked,
                                  boolean seen) {
    }

    /** How full each bowl is now, 0 to 1. */
    public record BowlsView(double food, double water) {
    }
}
