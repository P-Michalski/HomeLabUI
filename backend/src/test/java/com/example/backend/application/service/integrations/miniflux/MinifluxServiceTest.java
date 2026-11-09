package com.example.backend.application.service.integrations.miniflux;

import com.example.backend.application.dto.integrations.miniflux.MinifluxDtos.Entry;
import com.example.backend.application.dto.integrations.miniflux.MinifluxDtos.Feed;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class MinifluxServiceTest {

    @Test
    void failingFeedsComeFirstThenTheMostUnread() {
        List<Feed> feeds = MinifluxService.toFeeds(List.of(
                Map.of("id", 1, "title", "few", "category", Map.of("title", "News")),
                Map.of("id", 2, "title", "many"),
                Map.of("id", 3, "title", "broken", "parsing_error_count", 4, "parsing_error_message", "Timeout")),
                Map.of("1", 2, "2", 9));

        assertEquals(List.of("broken", "many", "few"), feeds.stream().map(Feed::title).toList());
        assertEquals(9, feeds.get(1).unread());
        assertEquals("News", feeds.get(2).category());
        assertEquals("Timeout", feeds.get(0).error());
    }

    @Test
    void emptyErrorMessageStaysEmpty() {
        assertNull(MinifluxService.toFeeds(List.of(Map.of("id", 1, "title", "a", "parsing_error_message", "")), Map.of()).get(0).error());
    }

    @Test
    void entriesNameTheirFeed() {
        Entry entry = MinifluxService.toEntries(List.of(Map.of("title", "News", "feed", Map.of("title", "Blog"), "published_at", "1970-01-01T00:01:40Z"))).get(0);

        assertEquals("Blog", entry.feed());
        assertEquals(100L, entry.published());
    }
}
