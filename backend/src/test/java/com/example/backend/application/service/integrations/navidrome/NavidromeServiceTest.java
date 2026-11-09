package com.example.backend.application.service.integrations.navidrome;

import com.example.backend.application.dto.integrations.navidrome.NavidromeDtos.Album;
import com.example.backend.application.dto.integrations.navidrome.NavidromeDtos.Overview;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class NavidromeServiceTest {

    @Test
    void tokenFollowsTheSubsonicExample() {
        // The example from the Subsonic API documentation.
        assertEquals("26719a1196d2a940705a59634eb18eab", NavidromeService.token("sesame", "c19b2d"));
    }

    @Test
    void errorsInsideANormalResponseAreRaised() {
        assertEquals("Navidrome rejected the username or password.", assertThrows(IllegalStateException.class, () ->
                NavidromeService.unwrap(Map.of("subsonic-response", Map.of("status", "failed", "error", Map.of("code", 40))))).getMessage());
        assertThrows(IllegalStateException.class, () -> NavidromeService.unwrap(Map.of("subsonic-response", Map.of("status", "failed", "error", Map.of("code", 70)))));
        assertEquals("ok", NavidromeService.unwrap(Map.of("subsonic-response", Map.of("status", "ok"))).get("status"));
    }

    @Test
    void overviewAddsUpArtistsAcrossLetters() {
        Overview overview = NavidromeService.toOverview("0.64", Map.of("count", 7, "scanning", true, "lastScan", "1970-01-01T00:01:40.5Z"), List.of(
                Map.of("name", "A", "artist", List.of(Map.of("albumCount", 2))),
                Map.of("name", "B", "artist", List.of(Map.of("albumCount", 3), Map.of("albumCount", 1)))));

        assertEquals(7, overview.songs());
        assertEquals(3, overview.artists());
        assertEquals(6, overview.albums());
        assertTrue(overview.scanning());
        assertEquals(100L, overview.lastScan());
    }

    @Test
    void albumWithoutAYearStaysEmpty() {
        Album album = NavidromeService.toAlbums(List.of(Map.of("name", "x", "songCount", 3))).get(0);

        assertNull(album.year());
        assertEquals(3, album.songs());
    }
}
