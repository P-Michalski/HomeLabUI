package com.example.backend.application.service.integrations.seerr;

import com.example.backend.application.dto.integrations.seerr.SeerrDtos.Overview;
import com.example.backend.application.dto.integrations.seerr.SeerrDtos.Request;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

/**
 * Jellyseerr, and the same API in Seerr (its successor) and Overseerr: media requests from the people who use the
 * media server, and approving or declining them. Uses the API key from Settings → General, sent in X-Api-Key.
 * <p>
 * A request names its title only by TMDB ID, so titles are looked up once and remembered: they do not change.
 */
@Service
@RequiredArgsConstructor
public class SeerrService {
    private static final String SERVICE_NAME = "Jellyseerr";
    private static final int LIST_SIZE = 20;
    private static final int MAX_REMEMBERED_TITLES = 5000;
    private static final Set<String> ACTIONS = Set.of("approve", "decline");

    private final IntegrationHttpClientFactory httpClients;
    /** "integration|movie|603" to title and year. */
    private final Map<String, String[]> titles = new ConcurrentHashMap<>();

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    private Map<String, Object> get(Integration integration, String path, Object... variables) {
        try {
            return ApiResponses.getObject(SERVICE_NAME, client(integration), path, variables);
        } catch (IntegrationCallException e) {
            // The API key always acts as the administrator, so a refusal means the key is wrong.
            if (e.getReason() == IntegrationCallException.Reason.FORBIDDEN) {
                throw new IntegrationCallException(SERVICE_NAME + " rejected the API key.", IntegrationCallException.Reason.AUTH);
            }
            throw e;
        }
    }

    public void testConnection(Integration integration) {
        // The count needs the key; /status answers without one.
        get(integration, "/api/v1/request/count");
    }

    public Overview getOverview(Integration integration) {
        Map<String, Object> counts = get(integration, "/api/v1/request/count");
        Map<String, Object> status = get(integration, "/api/v1/status");
        Map<String, Object> issues = get(integration, "/api/v1/issue/count");
        return new Overview(text(status, "version"), flag(status, "updateAvailable"), whole(counts, "total"), whole(counts, "pending"),
                whole(counts, "approved"), whole(counts, "processing"), whole(counts, "available"), whole(counts, "declined"),
                whole(counts, "movie"), whole(counts, "tv"), whole(issues, "open"));
    }

    public List<Request> getRequests(Integration integration) {
        return requests(integration, "all");
    }

    public List<Request> getPending(Integration integration) {
        return requests(integration, "pending");
    }

    public void decide(Integration integration, String action, Object id) {
        if (!ACTIONS.contains(action)) {
            throw new IllegalStateException("Unsupported action: " + action);
        }
        long request = requestId(id);
        ApiResponses.guarded(SERVICE_NAME, () -> client(integration).post().uri("/api/v1/request/{id}/{action}", request, action)
                .retrieve().toBodilessEntity());
    }

    static long requestId(Object id) {
        try {
            long value = Long.parseLong(String.valueOf(id));
            if (value > 0) return value;
        } catch (NumberFormatException e) {
            // Refused below.
        }
        throw new IllegalStateException("That is not a Jellyseerr request.");
    }

    private List<Request> requests(Integration integration, String filter) {
        List<Map<String, Object>> raw = children(get(integration, "/api/v1/request?take={take}&skip=0&sort=added&filter={filter}", LIST_SIZE, filter), "results");
        // Missing titles are looked up one after another over one client; after that they come from memory. Not in
        // parallel: a burst of connections can trip the flood protection of a router between the networks.
        RestClient client = client(integration);
        raw.stream().filter(request -> !titles.containsKey(titleKey(integration, request))).forEach(request -> lookUp(client, integration, request));
        return toRequests(raw, request -> titles.get(titleKey(integration, request)));
    }

    private static String titleKey(Integration integration, Map<String, Object> request) {
        Map<String, Object> media = child(request, "media");
        return integration.getId() + "|" + text(media, "mediaType") + "|" + whole(media, "tmdbId");
    }

    private void lookUp(RestClient client, Integration integration, Map<String, Object> request) {
        Map<String, Object> media = child(request, "media");
        boolean tv = "tv".equals(text(media, "mediaType"));
        long tmdb = whole(media, "tmdbId");
        try {
            Map<String, Object> details = client.get().uri(tv ? "/api/v1/tv/{id}" : "/api/v1/movie/{id}", tmdb).retrieve()
                    .body(new org.springframework.core.ParameterizedTypeReference<Map<String, Object>>() {
                    });
            if (details == null) return;
            String title = text(details, tv ? "name" : "title");
            String date = text(details, tv ? "firstAirDate" : "releaseDate");
            if (title == null) return;
            if (titles.size() >= MAX_REMEMBERED_TITLES) titles.clear();
            titles.put(titleKey(integration, request), new String[]{title, date != null && date.length() >= 4 ? date.substring(0, 4) : null});
        } catch (RestClientException e) {
            // Shown by its TMDB number instead; tried again next time.
        }
    }

    static List<Request> toRequests(List<Map<String, Object>> requests, java.util.function.Function<Map<String, Object>, String[]> titleOf) {
        return requests.stream().map(request -> {
            Map<String, Object> media = child(request, "media");
            String[] title = titleOf.apply(request);
            List<Integer> seasons = children(request, "seasons").stream().map(season -> (int) whole(season, "seasonNumber")).sorted().toList();
            return new Request(whole(request, "id"), title != null ? title[0] : "TMDB " + whole(media, "tmdbId"), title != null ? title[1] : null,
                    Objects.requireNonNullElse(text(request, "type"), text(media, "mediaType")), seasons, flag(request, "is4k"),
                    (int) whole(request, "status"), (int) whole(media, "status"),
                    Objects.requireNonNullElse(text(child(request, "requestedBy"), "displayName"), "?"),
                    ApiResponses.epochSeconds(Optional.ofNullable(text(request, "createdAt")).map(date -> date.replace("Z", "+00:00")).orElse(null)));
        }).toList();
    }
}
