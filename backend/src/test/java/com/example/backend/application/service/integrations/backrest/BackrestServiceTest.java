package com.example.backend.application.service.integrations.backrest;

import com.example.backend.application.dto.integrations.backrest.BackrestDtos.Backup;
import com.example.backend.application.dto.integrations.backrest.BackrestDtos.Overview;
import com.example.backend.application.dto.integrations.backrest.BackrestDtos.Plan;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class BackrestServiceTest {
    // As Backrest 1.x answers: int64 values are strings, recent backups are parallel arrays.
    private static final Map<String, Object> CONFIG = Map.of(
            "instance", "hl-extra",
            "repos", List.of(Map.of("id", "local", "password", "secret")),
            "plans", List.of(
                    Map.of("id", "stack-configs", "repo", "local", "schedule", Map.of("cron", "0 */6 * * *")),
                    Map.of("id", "photos", "repo", "local", "schedule", Map.of("maxFrequencyDays", 1)),
                    Map.of("id", "manual", "repo", "local")));
    private static final Map<String, Object> SUMMARY = Map.of("planSummaries", List.of(
            Map.of("id", "stack-configs", "backupsSuccessLast30days", "3", "bytesAddedLast30days", "7535729", "nextBackupTimeMs", "1795474800000",
                    "recentBackups", Map.of("timestampMs", List.of("1795455627907", "1795434027907"), "durationMs", List.of("1849", "1500"),
                            "status", List.of("STATUS_SUCCESS", "STATUS_SUCCESS"), "bytesAdded", List.of("7535729", "1024"))),
            Map.of("id", "photos", "backupsSuccessLast30days", "1", "backupsFailed30days", "2",
                    "recentBackups", Map.of("timestampMs", List.of("1795400000000", "1795460000000"), "durationMs", List.of("900", "40"),
                            "status", List.of("STATUS_SUCCESS", "STATUS_ERROR"), "bytesAdded", List.of("10", "0")))));

    @Test
    void readsEachPlanFromTheConfigAndTheSummaryFailingFirst() {
        List<Plan> plans = BackrestService.toPlans(CONFIG, SUMMARY);

        assertEquals(List.of("photos", "manual", "stack-configs"), plans.stream().map(Plan::id).toList());
        Plan photos = plans.get(0);
        assertEquals("ERROR", photos.status());
        assertEquals(1795460000000L, photos.lastBackupAt());
        assertEquals("every 1d", photos.schedule());
        assertEquals(2, photos.failures30Days());
        assertEquals("NONE", plans.get(1).status());
        assertNull(plans.get(1).schedule());
        Plan stack = plans.get(2);
        assertEquals("SUCCESS", stack.status());
        assertEquals(1849L, stack.lastDurationMs());
        assertEquals(1795474800000L, stack.nextBackupAt());
        assertEquals("0 */6 * * *", stack.schedule());
    }

    @Test
    void listsRecentBackupsOfAllPlansNewestFirst() {
        List<Backup> backups = BackrestService.toBackups(CONFIG, SUMMARY);

        assertEquals(List.of(1795460000000L, 1795455627907L, 1795434027907L, 1795400000000L), backups.stream().map(Backup::at).toList());
        assertEquals("local", backups.get(0).repo());
    }

    @Test
    void sumsUpTheInstance() {
        Overview overview = BackrestService.toOverview("hl-extra", 1, BackrestService.toPlans(CONFIG, SUMMARY));

        assertEquals(3, overview.plans());
        assertEquals(1, overview.failingPlans());
        assertEquals(1795460000000L, overview.lastBackupAt());
        assertEquals("ERROR", overview.lastStatus());
        assertEquals(6, overview.backups30Days());
        assertEquals(2, overview.failures30Days());
    }

    @Test
    void mapsBackrestStatuses() {
        assertEquals("RUNNING", BackrestService.status("STATUS_INPROGRESS"));
        assertEquals("CANCELLED", BackrestService.status("STATUS_USER_CANCELLED"));
        assertEquals("WARNING", BackrestService.status("STATUS_WARNING"));
        assertEquals("NONE", BackrestService.status(null));
        assertEquals(0, BackrestService.parse("not a number"));
    }
}
