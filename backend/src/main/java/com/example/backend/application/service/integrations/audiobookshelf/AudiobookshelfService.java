package com.example.backend.application.service.integrations.audiobookshelf;

import com.example.backend.application.dto.integrations.audiobookshelf.AudiobookshelfDtos.Library;
import com.example.backend.application.dto.integrations.audiobookshelf.AudiobookshelfDtos.Overview;
import com.example.backend.application.dto.integrations.audiobookshelf.AudiobookshelfDtos.RecentItem;
import com.example.backend.application.dto.integrations.audiobookshelf.AudiobookshelfDtos.Session;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class AudiobookshelfService {
    private static final String SERVICE_NAME = "Audiobookshelf";
    private static final int RECENT_ITEMS = 15;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), path, variables);
    }

    private List<Map<String, Object>> libraries(Integration integration) {
        return children(object(integration, "/api/libraries"), "libraries");
    }

    private Map<String, Object> statistics(Integration integration, Map<String, Object> library) {
        return object(integration, "/api/libraries/{id}/stats", text(library, "id"));
    }

    public void testConnection(Integration integration) {
        libraries(integration);
    }

    public Overview getOverview(Integration integration) {
        List<Map<String, Object>> libraries = libraries(integration);
        List<Map<String, Object>> statistics = libraries.stream().map(library -> statistics(integration, library)).toList();
        return toOverview(text(object(integration, "/status"), "serverVersion"), statistics, children(object(integration, "/api/users/online"), "openSessions").size());
    }

    public List<Library> getLibraries(Integration integration) {
        return libraries(integration).stream().map(library -> toLibrary(library, statistics(integration, library))).toList();
    }

    public List<RecentItem> getRecentlyAdded(Integration integration) {
        List<RecentItem> items = new ArrayList<>();
        for (Map<String, Object> library : libraries(integration)) {
            items.addAll(toRecentItems(text(library, "name"), children(object(integration, "/api/libraries/{id}/items?limit={limit}&sort=addedAt&desc=1", text(library, "id"), RECENT_ITEMS), "results")));
        }
        return items.stream().sorted(Comparator.comparing(RecentItem::added, Comparator.nullsLast(Comparator.reverseOrder()))).limit(RECENT_ITEMS).toList();
    }

    public List<Session> getListening(Integration integration) {
        return toSessions(children(object(integration, "/api/users/online"), "openSessions"));
    }

    static Overview toOverview(String version, List<Map<String, Object>> statistics, long listening) {
        return new Overview(
                version,
                statistics.size(),
                statistics.stream().mapToLong(stats -> whole(stats, "totalItems")).sum(),
                statistics.stream().mapToLong(stats -> whole(stats, "totalAuthors")).sum(),
                statistics.stream().mapToLong(stats -> whole(stats, "totalSize")).sum(),
                statistics.stream().mapToDouble(stats -> decimal(stats, "totalDuration")).sum(),
                listening
        );
    }

    static Library toLibrary(Map<String, Object> library, Map<String, Object> stats) {
        return new Library(text(library, "name"), text(library, "mediaType"), whole(stats, "totalItems"), whole(stats, "totalSize"), decimal(stats, "totalDuration"));
    }

    /** Audiobookshelf dates are in milliseconds, and podcasts name their author in a different field from books. */
    static List<RecentItem> toRecentItems(String library, List<Map<String, Object>> items) {
        return items.stream()
                .map(item -> {
                    Map<String, Object> metadata = child(child(item, "media"), "metadata");
                    return new RecentItem(text(metadata, "title"), metadata.get("authorName") != null ? text(metadata, "authorName") : text(metadata, "author"), library,
                            item.get("addedAt") instanceof Number added ? added.longValue() / 1000 : null);
                })
                .toList();
    }

    static List<Session> toSessions(List<Map<String, Object>> sessions) {
        return sessions.stream()
                .map(session -> {
                    double duration = decimal(session, "duration");
                    return new Session(text(session, "displayTitle"), text(session, "displayAuthor"), text(child(session, "deviceInfo"), "clientName"),
                            duration > 0 ? Math.min(decimal(session, "currentTime") / duration * 100, 100) : 0);
                })
                .toList();
    }
}
