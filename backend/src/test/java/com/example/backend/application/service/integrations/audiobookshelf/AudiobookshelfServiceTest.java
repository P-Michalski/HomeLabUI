package com.example.backend.application.service.integrations.audiobookshelf;

import com.example.backend.application.dto.integrations.audiobookshelf.AudiobookshelfDtos.Library;
import com.example.backend.application.dto.integrations.audiobookshelf.AudiobookshelfDtos.Overview;
import com.example.backend.application.dto.integrations.audiobookshelf.AudiobookshelfDtos.RecentItem;
import com.example.backend.application.dto.integrations.audiobookshelf.AudiobookshelfDtos.Session;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class AudiobookshelfServiceTest {

    @Test
    void overviewAddsUpLibraries() {
        Overview overview = AudiobookshelfService.toOverview("2.37", List.of(
                Map.of("totalItems", 3, "totalSize", 10, "totalDuration", 60.5, "totalAuthors", 2),
                Map.of("totalItems", 4, "totalSize", 5, "totalDuration", 30)), 1);

        assertEquals(2, overview.libraries());
        assertEquals(7, overview.items());
        assertEquals(15, overview.size());
        assertEquals(90.5, overview.durationSeconds());
        assertEquals(1, overview.listening());
    }

    @Test
    void libraryReadsItsStatistics() {
        Library library = AudiobookshelfService.toLibrary(Map.of("name", "Books", "mediaType", "book"), Map.of("totalItems", 3, "totalDuration", 60));

        assertEquals("book", library.type());
        assertEquals(3, library.items());
    }

    @Test
    void booksAndPodcastsNameTheirAuthorAndDatesBecomeSeconds() {
        List<RecentItem> items = AudiobookshelfService.toRecentItems("All", List.of(
                Map.of("addedAt", 100000, "media", Map.of("metadata", Map.of("title", "Book", "authorName", "Sam"))),
                Map.of("addedAt", 200000, "media", Map.of("metadata", Map.of("title", "Show", "author", "Alex")))));

        assertEquals("Sam", items.get(0).author());
        assertEquals("Alex", items.get(1).author());
        assertEquals(100L, items.get(0).added());
    }

    @Test
    void sessionShowsProgress() {
        Session session = AudiobookshelfService.toSessions(List.of(Map.of("displayTitle", "Book", "currentTime", 12, "duration", 48, "deviceInfo", Map.of("clientName", "Phone")))).get(0);

        assertEquals(25, session.percent());
        assertEquals("Phone", session.device());
    }
}
