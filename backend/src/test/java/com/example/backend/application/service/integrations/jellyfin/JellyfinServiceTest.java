package com.example.backend.application.service.integrations.jellyfin;

import com.example.backend.application.dto.integrations.jellyfin.JellyfinDtos.MediaItem;
import com.example.backend.application.dto.integrations.jellyfin.JellyfinDtos.Overview;
import com.example.backend.application.dto.integrations.jellyfin.JellyfinDtos.Stream;
import com.example.backend.application.dto.integrations.jellyfin.JellyfinDtos.Task;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class JellyfinServiceTest {

    @Test
    void overviewReadsCounts() {
        Overview overview = JellyfinService.toOverview(Map.of("ServerName", "media", "Version", "10", "HasUpdateAvailable", true), Map.of("MovieCount", 4, "EpisodeCount", 9), 2);

        assertEquals(4, overview.movies());
        assertEquals(9, overview.episodes());
        assertEquals(2, overview.playing());
        assertTrue(overview.updateAvailable());
    }

    @Test
    void onlySessionsThatArePlayingCount() {
        List<Stream> streams = JellyfinService.toStreams(List.of(
                Map.of("UserName", "idle"),
                Map.of("UserName", "sam", "DeviceName", "TV",
                        "NowPlayingItem", Map.of("Name", "Pilot", "SeriesName", "Show", "RunTimeTicks", 200),
                        "PlayState", Map.of("PositionTicks", 50, "IsPaused", true, "PlayMethod", "Transcode"))));

        assertEquals(1, streams.size());
        assertEquals("Show · Pilot", streams.get(0).title());
        assertEquals(25, streams.get(0).percent());
        assertTrue(streams.get(0).paused());
    }

    @Test
    void recentItemsReadSevenDigitDates() {
        MediaItem item = JellyfinService.toMediaItems(List.of(Map.of("Name", "Film", "Type", "Movie", "ProductionYear", 2020, "DateCreated", "1970-01-01T00:01:40.5283726Z"))).get(0);

        assertEquals(100L, item.added());
        assertEquals("2020", item.detail());
    }

    @Test
    void runningThenFailedTasksComeFirst() {
        List<Task> tasks = JellyfinService.toTasks(List.of(
                Map.of("Name", "a done", "State", "Idle", "LastExecutionResult", Map.of("Status", "Completed")),
                Map.of("Name", "b failed", "State", "Idle", "LastExecutionResult", Map.of("Status", "Failed", "ErrorMessage", "boom")),
                Map.of("Name", "c running", "State", "Running", "CurrentProgressPercentage", 40.0)));

        assertEquals(List.of("c running", "b failed", "a done"), tasks.stream().map(Task::name).toList());
        assertEquals("boom", tasks.get(1).error());
    }
}
