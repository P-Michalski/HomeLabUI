package com.example.backend.application.service.integrations.miniflux;

import com.example.backend.application.dto.integrations.miniflux.MinifluxDtos.Category;
import com.example.backend.application.dto.integrations.miniflux.MinifluxDtos.Entry;
import com.example.backend.application.dto.integrations.miniflux.MinifluxDtos.Feed;
import com.example.backend.application.dto.integrations.miniflux.MinifluxDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class MinifluxService {
    private static final String SERVICE_NAME = "Miniflux";
    private static final String API = "/v1";
    private static final int ENTRY_LIMIT = 30;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path, variables);
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path);
    }

    public void testConnection(Integration integration) {
        object(integration, "/me");
    }

    public Overview getOverview(Integration integration) {
        List<Feed> feeds = getFeeds(integration);
        return new Overview(text(object(integration, "/version"), "version"), feeds.stream().mapToLong(Feed::unread).sum(), feeds.size(),
                list(integration, "/categories").size(), feeds.stream().filter(feed -> feed.errors() > 0).count());
    }

    public List<Feed> getFeeds(Integration integration) {
        return toFeeds(list(integration, "/feeds"), child(object(integration, "/feeds/counters"), "unreads"));
    }

    public List<Category> getCategories(Integration integration) {
        return list(integration, "/categories?counts=true").stream()
                .map(category -> new Category(text(category, "title"), whole(category, "feed_count"), whole(category, "total_unread")))
                .sorted(Comparator.comparingLong(Category::unread).reversed().thenComparing(Category::title))
                .toList();
    }

    public List<Entry> getUnread(Integration integration) {
        return toEntries(children(object(integration, "/entries?status=unread&limit={limit}&order=published_at&direction=desc", ENTRY_LIMIT), "entries"));
    }

    /** Feeds that fail come first, then the ones with the most to read. */
    static List<Feed> toFeeds(List<Map<String, Object>> feeds, Map<String, Object> unread) {
        return feeds.stream()
                .map(feed -> {
                    String error = text(feed, "parsing_error_message");
                    return new Feed(text(feed, "title"), text(child(feed, "category"), "title"), whole(unread, text(feed, "id")), flag(feed, "disabled"),
                            whole(feed, "parsing_error_count"), error == null || error.isEmpty() ? null : error, epochSeconds(text(feed, "checked_at")));
                })
                .sorted(Comparator.comparingLong(Feed::errors).reversed().thenComparing(Comparator.comparingLong(Feed::unread).reversed()).thenComparing(Feed::title))
                .toList();
    }

    static List<Entry> toEntries(List<Map<String, Object>> entries) {
        return entries.stream()
                .map(entry -> new Entry(text(entry, "title"), text(child(entry, "feed"), "title"), epochSeconds(text(entry, "published_at"))))
                .toList();
    }
}
