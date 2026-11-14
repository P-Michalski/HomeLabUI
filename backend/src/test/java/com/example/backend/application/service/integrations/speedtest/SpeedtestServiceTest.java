package com.example.backend.application.service.integrations.speedtest;

import com.example.backend.application.dto.integrations.metrics.MetricHistory;
import com.example.backend.application.dto.integrations.speedtest.SpeedtestDtos.Result;
import com.example.backend.application.dto.integrations.speedtest.SpeedtestDtos.Stats;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class SpeedtestServiceTest {
    /** Shaped like a real result from Speedtest Tracker 1.15 in the test lab. */
    private static Map<String, Object> result(long id, String status, long downloadBits, String timestamp) {
        return Map.of("id", id, "status", status, "ping", 2.017, "download_bits", downloadBits, "upload_bits", 391_736_496,
                "created_at", "2026-11-14 12:10:45",
                "data", Map.of("timestamp", timestamp, "isp", "Proxnet Sp.j.", "packetLoss", 0,
                        "ping", Map.of("jitter", 0.25, "latency", 2.017),
                        "server", Map.of("name", "Orange Polska", "location", "Kraków")));
    }

    @Test
    void aResultCarriesSpeedsInBitsAndTheTestsOwnTime() {
        Result result = SpeedtestService.toResult(result(1, "completed", 938_792_144, "2026-11-14T11:11:05Z"));

        assertEquals(938_792_144L, result.downloadBits());
        assertEquals(391_736_496L, result.uploadBits());
        assertEquals(0.25, result.jitter());
        assertEquals(0.0, result.packetLoss());
        assertEquals("Orange Polska (Kraków)", result.server());
        assertEquals(1794654665L, result.time());
        assertNull(result.healthy());
    }

    @Test
    void historyIsOldestFirstInMegabits() {
        MetricHistory history = SpeedtestService.toHistory(List.of(
                result(2, "completed", 500_000_000, "2026-11-14T12:00:00Z"),
                result(1, "completed", 900_000_000, "2026-11-14T11:00:00Z")));

        assertEquals(2, history.times().size());
        assertEquals(List.of(900.0, 500.0), history.series().get(0).values());
        assertEquals("Upload", history.series().get(1).label());
    }

    @Test
    void statsReadBitsPerSecond() {
        Stats stats = SpeedtestService.toStats(Map.of("total_results", 3,
                "download", Map.of("avg_bits", 900_000_000, "min_bits", 800_000_000, "max_bits", 950_000_000),
                "upload", Map.of("avg_bits", 400_000_000), "ping", Map.of("avg", 2.5)), "week");

        assertEquals(3, stats.tests());
        assertEquals(800_000_000L, stats.downloadMin());
        assertEquals(2.5, stats.pingAvg());
        assertNull(stats.uploadMin());
    }

    @Test
    void aWidgetWithoutAPeriodGetsTheDefault() {
        assertEquals("week", SpeedtestService.periodOr(null, "week"));
        assertEquals("week", SpeedtestService.periodOr("year", "week"));
        assertEquals("day", SpeedtestService.periodOr("day", "week"));
    }
}
