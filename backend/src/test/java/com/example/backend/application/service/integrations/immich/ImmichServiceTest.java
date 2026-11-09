package com.example.backend.application.service.integrations.immich;

import com.example.backend.application.dto.integrations.immich.ImmichDtos.Album;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.Feature;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.Queue;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.UserUsage;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ImmichServiceTest {

    @Test
    void busyAndFailedQueuesComeFirst() {
        List<Queue> queues = ImmichService.toQueues(List.of(
                queue("idle", 0, 0, 0),
                queue("failing", 0, 0, 2),
                queue("busy", 3, 10, 0)
        ));

        assertEquals(List.of("busy", "failing", "idle"), queues.stream().map(Queue::name).toList());
        assertEquals(10, queues.get(0).waiting());
    }

    private static Map<String, Object> queue(String name, int active, int waiting, int failed) {
        return Map.of("name", name, "isPaused", false, "statistics", Map.of("active", active, "waiting", waiting, "failed", failed, "delayed", 0));
    }

    @Test
    void usersWithoutAQuotaHaveNoLimit() {
        Map<String, Object> unlimited = new HashMap<>(Map.of("userName", "Admin", "usage", 50));
        unlimited.put("quotaSizeInBytes", null);

        List<UserUsage> users = ImmichService.toUsers(Map.of("usageByUser", List.of(
                Map.of("userName", "Bob", "usage", 10, "quotaSizeInBytes", 100),
                unlimited
        )));

        assertEquals("Admin", users.get(0).name());
        assertNull(users.get(0).quota());
        assertEquals(100, users.get(1).quota());
    }

    @Test
    void newerReleaseIsReported() {
        assertTrue(ImmichService.toVersion(Map.of("version", "v3.3.6"), Map.of("releaseVersion", "v3.4.0")).updateAvailable());
        assertFalse(ImmichService.toVersion(Map.of("version", "v3.3.6"), Map.of("releaseVersion", "v3.3.6")).updateAvailable());
    }

    @Test
    void aMissingVersionCheckIsNotAnUpdate() {
        assertFalse(ImmichService.toVersion(Map.of("version", "v3.3.6"), Map.of()).updateAvailable());
    }

    @Test
    void albumsAreSortedBySize() {
        List<Album> albums = ImmichService.toAlbums(List.of(
                Map.of("albumName", "Small", "assetCount", 1, "updatedAt", "1970-01-01T00:01:00.000Z"),
                Map.of("albumName", "Big", "assetCount", 9, "shared", true)
        ));

        assertEquals("Big", albums.get(0).name());
        assertTrue(albums.get(0).shared());
        assertEquals(60, albums.get(1).lastUpdated());
    }

    @Test
    void onlyKnownFeaturesAreShown() {
        List<Feature> features = ImmichService.toFeatures(Map.of("smartSearch", true, "oauthAutoLaunch", true)).features();

        assertEquals(List.of(new Feature("Smart search", true)), features);
    }
}
