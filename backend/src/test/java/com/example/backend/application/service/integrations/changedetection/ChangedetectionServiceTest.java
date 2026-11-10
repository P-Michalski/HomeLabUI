package com.example.backend.application.service.integrations.changedetection;

import com.example.backend.application.dto.integrations.changedetection.ChangedetectionDtos.Overview;
import com.example.backend.application.dto.integrations.changedetection.ChangedetectionDtos.Watch;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ChangedetectionServiceTest {

    @Test
    void failingSitesComeFirstThenRecentChanges() {
        List<Watch> watches = ChangedetectionService.toWatches(Map.of(
                "a", Map.of("title", "older", "url", "http://a", "last_changed", 10, "last_error", false),
                "b", Map.of("title", "newer", "url", "http://b", "last_changed", 20, "last_error", false),
                "c", Map.of("title", "broken", "url", "http://c", "last_changed", 0, "last_error", "Timeout")));

        assertEquals(List.of("broken", "newer", "older"), watches.stream().map(Watch::name).toList());
        assertEquals("Timeout", watches.get(0).error());
    }

    @Test
    void nameFallsBackToPageTitleThenAddress() {
        assertEquals("Page", ChangedetectionService.toWatches(Map.of("a", Map.of("page_title", "Page", "url", "http://a"))).get(0).name());
        assertEquals("http://a", ChangedetectionService.toWatches(Map.of("a", Map.of("url", "http://a"))).get(0).name());
    }

    @Test
    void aSiteThatNeverChangedIsNotUnviewed() {
        Watch watch = ChangedetectionService.toWatches(Map.of("a", Map.of("url", "http://a", "last_changed", 0, "viewed", false))).get(0);

        assertFalse(watch.unviewed());
        assertNull(watch.lastChanged());
    }

    @Test
    void overviewCountsStates() {
        Overview overview = ChangedetectionService.toOverview(Map.of("version", "0.70", "queue_size", 2), List.of(
                new Watch("a", "u", true, true, 1L, 1L, null),
                new Watch("b", "u", false, false, null, 1L, "Failed")));

        assertEquals(2, overview.watches());
        assertEquals(1, overview.unviewed());
        assertEquals(1, overview.failing());
        assertEquals(1, overview.paused());
        assertEquals(2, overview.queued());
        assertTrue(overview.version().startsWith("0."));
    }
}
