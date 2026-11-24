package com.example.backend.application.service.integrations.bazarr;

import com.example.backend.application.dto.integrations.bazarr.BazarrDtos.Overview;
import com.example.backend.application.dto.integrations.bazarr.BazarrDtos.Wanted;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class BazarrServiceTest {

    @Test
    void readsTheOverviewAndLeavesOutALinkBazarrDoesNotUse() {
        Overview overview = BazarrService.toOverview(
                Map.of("bazarr_version", "1.6.2", "sonarr_version", "4.0.16.2944", "radarr_version", ""),
                Map.of("episodes", 12, "movies", 3, "providers", 1, "sonarr_signalr", "LIVE", "radarr_signalr", ""),
                List.of("Sonarr: unreachable"), 3, 4, "1.6.3");

        assertEquals("1.6.2", overview.version());
        assertTrue(overview.updateAvailable());
        assertEquals(12, overview.missingEpisodes());
        assertEquals(3, overview.missingMovies());
        assertEquals(1, overview.throttledProviders());
        assertEquals("LIVE", overview.sonarr());
        assertNull(overview.radarr());
        assertEquals(List.of("Sonarr: unreachable"), overview.health());
    }

    @Test
    void takesTheNewestStableRelease() {
        assertEquals("1.6.2", BazarrService.latestRelease(List.of(
                Map.of("name", "v1.6.3-beta.4", "prerelease", true),
                Map.of("name", "v1.6.2", "prerelease", false),
                Map.of("name", "v1.6.1", "prerelease", false))));
        assertNull(BazarrService.latestRelease(List.of()));
    }

    @Test
    void readsWantedEpisodesAndMoviesWithTheirLanguages() {
        List<Wanted> episodes = BazarrService.toWantedEpisodes(List.of(Map.of("seriesTitle", "Severance", "episode_number", "2x03",
                "episodeTitle", "Who Is Alive?", "missing_subtitles", List.of(Map.of("name", "Polish"), Map.of("name", "English")))));
        List<Wanted> movies = BazarrService.toWantedMovies(List.of(Map.of("title", "Dune", "missing_subtitles", List.of(Map.of("name", "Polish")))));

        assertEquals(new Wanted("EPISODE", "Severance", "2x03", "Who Is Alive?", List.of("Polish", "English")), episodes.get(0));
        assertEquals(new Wanted("MOVIE", "Dune", null, null, List.of("Polish")), movies.get(0));
    }
}
