package com.example.backend.application.service.integrations.prowlarr;

import com.example.backend.application.dto.integrations.prowlarr.ProwlarrDtos.HistoryEntry;
import com.example.backend.application.dto.integrations.prowlarr.ProwlarrDtos.Indexer;
import com.example.backend.application.dto.integrations.prowlarr.ProwlarrDtos.Overview;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class ProwlarrServiceTest {

    @Test
    void indexersAreJoinedWithStatisticsAndFailuresComeFirst() {
        List<Indexer> indexers = ProwlarrService.toIndexers(
                List.of(Map.of("id", 1, "name", "fine", "enable", true), Map.of("id", 2, "name", "broken", "enable", true), Map.of("id", 3, "name", "new")),
                List.of(Map.of("indexerId", 1, "numberOfQueries", 5), Map.of("indexerId", 2, "numberOfFailedQueries", 2, "numberOfFailedGrabs", 1)));

        assertEquals("broken", indexers.get(0).name());
        assertEquals(3, indexers.get(0).failed());
        assertEquals(5, indexers.get(1).queries());
        assertEquals(0, indexers.get(2).queries());
    }

    @Test
    void overviewAddsUpIndexers() {
        Overview overview = ProwlarrService.toOverview("2.7", List.of(new Indexer("a", "usenet", "private", true, 2, 1, 0, 3), new Indexer("b", "torrent", "public", false, 3, 0, 1, 4)), 2, 1);

        assertEquals(2, overview.indexers());
        assertEquals(1, overview.enabled());
        assertEquals(5, overview.queries());
        assertEquals(1, overview.failed());
    }

    @Test
    void historyNamesItsIndexerAndKeepsAnUnknownOneEmpty() {
        List<HistoryEntry> history = ProwlarrService.toHistory(List.of(
                Map.of("indexerId", 1, "eventType", "indexerQuery", "successful", true, "data", Map.of("query", "test"), "date", "1970-01-01T00:01:40Z"),
                Map.of("indexerId", 9, "eventType", "releaseGrabbed")), List.of(Map.of("id", 1, "name", "Fake")));

        assertEquals("Fake", history.get(0).indexer());
        assertEquals("test", history.get(0).query());
        assertEquals(100L, history.get(0).date());
        assertNull(history.get(1).indexer());
    }
}
