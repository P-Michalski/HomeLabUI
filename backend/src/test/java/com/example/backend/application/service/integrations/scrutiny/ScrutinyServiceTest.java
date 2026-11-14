package com.example.backend.application.service.integrations.scrutiny;

import com.example.backend.application.dto.integrations.scrutiny.ScrutinyDtos.Details;
import com.example.backend.application.dto.integrations.scrutiny.ScrutinyDtos.Disk;
import com.example.backend.application.dto.integrations.scrutiny.ScrutinyDtos.Overview;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ScrutinyServiceTest {
    private static Map<String, Object> entry(String host, String device, int status, Integer temp, boolean archived) {
        Map<String, Object> deviceMap = new HashMap<>(Map.of("host_id", host, "device_name", device, "model_name", "SanDisk SD8SNAT064G",
                "serial_number", "154807440107", "capacity", 64_023_257_088L, "device_status", status, "archived", archived));
        Map<String, Object> smart = temp == null ? Map.of() : Map.of("temp", temp, "power_on_hours", 235, "collector_date", "2026-11-14T11:15:00Z");
        return Map.of("device", deviceMap, "smart", smart);
    }

    @Test
    void disksWithProblemsComeFirstAndArchivedOnesAreLeftOut() {
        List<Disk> disks = ScrutinyService.toDisks(Map.of(
                "a", entry("eredin", "sda", 0, 33, false),
                "b", entry("demo", "sdz", 1, 41, false),
                "c", entry("old", "sdy", 0, null, true)));

        assertEquals(2, disks.size());
        assertEquals("demo", disks.get(0).host());
        assertEquals(41L, disks.get(0).temperature());
        assertEquals(1794654900L, disks.get(1).lastSeen());
    }

    @Test
    void theOverviewCountsBothKindsOfFailure() {
        Overview overview = ScrutinyService.toOverview(ScrutinyService.toDisks(Map.of(
                "a", entry("eredin", "sda", 0, 33, false),
                "b", entry("nas", "sdb", 1, 45, false),
                "c", entry("nas", "sdc", 3, null, false))));

        assertEquals(3, overview.disks());
        assertEquals(1, overview.healthy());
        assertEquals(2, overview.failedSmart());
        assertEquals(1, overview.failedScrutiny());
        assertEquals(45L, overview.hottest());
        assertEquals(2, overview.hosts());
    }

    @Test
    void detailsShowFailingAndCriticalAttributes() {
        Map<String, Object> data = Map.of(
                "device", Map.of("scrutiny_uuid", "u-1", "host_id", "demo", "device_name", "sdz", "device_status", 1),
                "smart_results", List.of(Map.of("temp", 33, "power_on_hours", 235, "power_cycle_count", 151, "date", "2026-11-14T11:15:00Z",
                        "attrs", Map.of(
                                "5", Map.of("value", 1, "worst", 1, "thresh", 10, "raw_string", "2048", "status", 1),
                                "9", Map.of("value", 100, "worst", 100, "thresh", 0, "raw_string", "235", "status", 0),
                                "187", Map.of("value", 100, "worst", 100, "thresh", 0, "raw_string", "0", "status", 0)))));
        Map<String, Object> metadata = Map.of(
                "5", Map.of("display_name", "Reallocated Sectors Count", "critical", true),
                "9", Map.of("display_name", "Power-On Hours", "critical", false),
                "187", Map.of("display_name", "Reported Uncorrectable Errors", "critical", true));

        Details details = ScrutinyService.toDetails(data, metadata);

        assertEquals(2, details.attributes().size());
        assertEquals("Reallocated Sectors Count", details.attributes().get(0).name());
        assertEquals("2048", details.attributes().get(0).raw());
        assertTrue(details.attributes().get(1).critical());
        assertEquals(151L, details.powerCycles());
    }

    @Test
    void onlyDiskIdsReachTheUrl() {
        assertThrows(IllegalStateException.class, () -> new ScrutinyService(null).getDetails(null, "../summary"));
    }
}
