package com.example.backend.application.service.integrations.sabnzbd;

import com.example.backend.application.dto.integrations.sabnzbd.SabnzbdDtos.HistoryItem;
import com.example.backend.application.dto.integrations.sabnzbd.SabnzbdDtos.Overview;
import com.example.backend.application.dto.integrations.sabnzbd.SabnzbdDtos.QueueItem;
import com.example.backend.application.dto.integrations.sabnzbd.SabnzbdDtos.Warning;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class SabnzbdServiceTest {

    @Test
    void numbersSentAsTextAreRead() {
        assertEquals(2.5, SabnzbdService.number(Map.of("a", "2.50"), "a"));
        assertEquals(3, SabnzbdService.number(Map.of("a", 3), "a"));
        assertEquals(0, SabnzbdService.number(Map.of("a", "unknown"), "a"));
        assertEquals(0, SabnzbdService.number(Map.of(), "a"));
    }

    @Test
    void overviewConvertsUnits() {
        Overview overview = SabnzbdService.toOverview("5.1", Map.of("kbpersec", "2.00", "mbleft", "1.00", "diskspace1", "1.00", "noofslots_total", 4, "status", "Downloading"), Map.of("day", 7));

        assertEquals(2048, overview.speed());
        assertEquals(1048576, overview.leftBytes());
        assertEquals(1073741824, overview.freeBytes());
        assertEquals(4, overview.queued());
        assertEquals(7, overview.day());
    }

    @Test
    void queueReadsProgressAndSize() {
        QueueItem item = SabnzbdService.toQueue(List.of(Map.of("filename", "x", "percentage", "40", "mb", "1.00"))).get(0);

        assertEquals(40, item.percent());
        assertEquals(1048576, item.sizeBytes());
    }

    @Test
    void historyDropsTheAddressFromFailedNames() {
        HistoryItem item = SabnzbdService.toHistory(List.of(Map.of("name", "Show - http://host/a.nzb", "status", "Failed", "fail_message", "Empty", "completed", 5))).get(0);

        assertEquals("Show", item.name());
        assertEquals("Empty", item.failure());
        assertEquals(5L, item.completed());
    }

    @Test
    void emptyFailureStaysEmpty() {
        assertNull(SabnzbdService.toHistory(List.of(Map.of("name", "ok", "fail_message", ""))).get(0).failure());
    }

    @Test
    void newestWarningsComeFirst() {
        List<Warning> warnings = SabnzbdService.toWarnings(List.of(Map.of("text", "old", "time", 1), Map.of("text", "new", "time", 2)));

        assertEquals("new", warnings.get(0).text());
    }
}
