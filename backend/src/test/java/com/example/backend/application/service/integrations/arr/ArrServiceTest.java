package com.example.backend.application.service.integrations.arr;

import com.example.backend.application.dto.integrations.arr.ArrDtos.Disk;
import com.example.backend.application.dto.integrations.arr.ArrDtos.HealthIssue;
import com.example.backend.application.dto.integrations.arr.ArrDtos.Library;
import com.example.backend.application.dto.integrations.arr.ArrDtos.Overview;
import com.example.backend.application.dto.integrations.arr.ArrDtos.QueueItem;
import com.example.backend.application.dto.integrations.arr.ArrDtos.Scheduled;
import com.example.backend.application.service.integrations.arr.ArrService.Kind;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class ArrServiceTest {

    @Test
    void overviewReadsSizesFromWhereEachAppKeepsThem() {
        Overview series = ArrService.toOverview(Kind.SONARR, "4", List.of(Map.of("monitored", true, "statistics", Map.of("sizeOnDisk", 10))), 1, 2, 3);
        Overview movies = ArrService.toOverview(Kind.RADARR, "6", List.of(Map.of("monitored", false, "sizeOnDisk", 20)), 0, 0, 0);

        assertEquals(10, series.sizeOnDisk());
        assertEquals(1, series.monitored());
        assertEquals(20, movies.sizeOnDisk());
        assertEquals(0, movies.monitored());
    }

    @Test
    void libraryIsCutButReportsItsTotal() {
        List<Map<String, Object>> movies = java.util.stream.IntStream.range(0, 250).<Map<String, Object>>mapToObj(i -> Map.of("title", "m" + i, "sortTitle", "m" + i)).toList();

        Library library = ArrService.toLibrary(Kind.RADARR, movies);

        assertEquals(250, library.total());
        assertEquals(200, library.items().size());
    }

    @Test
    void queueShowsHowMuchIsDownloaded() {
        QueueItem item = ArrService.toQueue(List.of(Map.of("title", "x", "size", 200, "sizeleft", 50))).get(0);

        assertEquals(75, item.percent());
    }

    @Test
    void upcomingEpisodeNamesItsSeries() {
        Scheduled episode = ArrService.toUpcoming(Kind.SONARR, List.of(Map.of("title", "Pilot", "seasonNumber", 1, "episodeNumber", 2, "series", Map.of("title", "Show"),
                "airDateUtc", "2026-01-01T00:00:00Z")), 0).get(0);

        assertEquals("Show", episode.title());
        assertEquals("S01E02 · Pilot", episode.detail());
    }

    @Test
    void upcomingMovieUsesItsNextReleaseDate() {
        Scheduled movie = ArrService.toUpcoming(Kind.RADARR, List.of(Map.of("title", "Film", "inCinemas", "1970-01-01T00:00:10Z", "digitalRelease", "1970-01-01T00:01:40Z", "physicalRelease", "1970-01-01T00:03:20Z")), 50).get(0);

        assertEquals(100L, movie.date());
    }

    @Test
    void artistsReadTheirStatisticsAndAlbumsNameTheirArtist() {
        Library library = ArrService.toLibrary(Kind.LIDARR, List.of(Map.of("artistName", "Band", "sortName", "band", "monitored", true,
                "statistics", Map.of("albumCount", 2, "percentOfTracks", 50.0, "sizeOnDisk", 9))));
        Scheduled album = ArrService.toUpcoming(Kind.LIDARR, List.of(Map.of("title", "Record", "artist", Map.of("artistName", "Band"),
                "releaseDate", "1970-01-01T00:01:40Z", "statistics", Map.of("percentOfTracks", 100.0))), 0).get(0);

        assertEquals("2 albums", library.items().get(0).detail());
        assertEquals(50, library.items().get(0).percent());
        assertEquals("Record", album.title());
        assertEquals("Band", album.detail());
        assertEquals(100L, album.date());
        assertEquals(true, album.downloaded());
    }

    @Test
    void errorsComeBeforeWarnings() {
        List<HealthIssue> issues = ArrService.toHealth(List.of(Map.of("type", "warning", "message", "a"), Map.of("type", "error", "message", "b")));

        assertEquals("b", issues.get(0).message());
    }

    @Test
    void mountsOfOneDiskAreListedOnce() {
        List<Disk> disks = ArrService.toDisks(List.of(
                Map.of("path", "/config", "freeSpace", 5, "totalSpace", 10),
                Map.of("path", "/", "freeSpace", 5, "totalSpace", 10),
                Map.of("path", "/tv", "freeSpace", 7, "totalSpace", 20)));

        assertEquals(List.of("/", "/tv"), disks.stream().map(Disk::path).toList());
    }
}
