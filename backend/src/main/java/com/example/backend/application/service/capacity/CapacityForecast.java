package com.example.backend.application.service.capacity;

import java.time.Duration;
import java.time.Instant;
import java.util.List;

/**
 * When a storage will be full, from how it grew: a straight line fitted (least squares) through the samples of the
 * last two weeks. A line is a simple model, but storage in a homelab mostly fills steadily (backups, photos, media),
 * and the samples the line rests on are shown next to the estimate, so a reader can judge it.
 */
public final class CapacityForecast {
    /** Samples older than this do not shape the trend: a change of habits shows within two weeks. */
    static final Duration WINDOW = Duration.ofDays(14);
    /** Too few or too close samples give a line that means nothing. */
    static final int MIN_SAMPLES = 4;
    static final Duration MIN_SPAN = Duration.ofHours(3);
    /** Growth below 0.05% of the size per day counts as steady: it would take over five years to fill up. */
    static final double STEADY_SHARE_PER_DAY = 0.0005;
    static final double MAX_DAYS = 3650;

    private CapacityForecast() {
    }

    public record Point(Instant time, double used, double total) {
    }

    /**
     * @param trend      COLLECTING (not enough samples yet), GROWING, STEADY or SHRINKING
     * @param perDay     bytes added per day (negative when it shrinks); null while collecting
     * @param daysToFull days until full at this rate; null unless growing (and capped at ten years)
     */
    public record Result(String trend, Double perDay, Double daysToFull) {
    }

    public static Result forecast(List<Point> points, Instant now) {
        List<Point> recent = points.stream().filter(point -> !point.time().isBefore(now.minus(WINDOW))).toList();
        if (recent.size() < MIN_SAMPLES
                || Duration.between(recent.get(0).time(), recent.get(recent.size() - 1).time()).compareTo(MIN_SPAN) < 0) {
            return new Result("COLLECTING", null, null);
        }
        double n = recent.size();
        double meanX = recent.stream().mapToDouble(point -> days(point.time(), now)).sum() / n;
        double meanY = recent.stream().mapToDouble(Point::used).sum() / n;
        double covariance = 0;
        double variance = 0;
        for (Point point : recent) {
            double dx = days(point.time(), now) - meanX;
            covariance += dx * (point.used() - meanY);
            variance += dx * dx;
        }
        double perDay = variance == 0 ? 0 : covariance / variance;
        Point last = recent.get(recent.size() - 1);
        double steady = STEADY_SHARE_PER_DAY * last.total();
        if (perDay > steady) {
            // From the fitted line's value now, not the last sample, so one noisy sample does not move the date.
            double usedNow = meanY + perDay * (days(now, now) - meanX);
            double days = Math.max(0, (last.total() - usedNow) / perDay);
            return new Result("GROWING", perDay, Math.min(days, MAX_DAYS));
        }
        return new Result(perDay < -steady ? "SHRINKING" : "STEADY", perDay, null);
    }

    /** Time as days before (negative) or after now, so the slope comes out per day. */
    private static double days(Instant time, Instant now) {
        return Duration.between(now, time).toMillis() / 86_400_000.0;
    }
}
