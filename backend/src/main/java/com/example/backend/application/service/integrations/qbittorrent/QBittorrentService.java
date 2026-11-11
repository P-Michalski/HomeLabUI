package com.example.backend.application.service.integrations.qbittorrent;

import com.example.backend.application.dto.integrations.qbittorrent.QBittorrentDtos.Category;
import com.example.backend.application.dto.integrations.qbittorrent.QBittorrentDtos.Overview;
import com.example.backend.application.dto.integrations.qbittorrent.QBittorrentDtos.Torrent;
import com.example.backend.application.dto.integrations.qbittorrent.QBittorrentDtos.TorrentList;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.integrations.core.SessionCache;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class QBittorrentService {
    private static final String SERVICE_NAME = "qBittorrent";
    private static final String API = "/api/v2";
    private static final int TORRENT_ROWS = 200;
    /** qBittorrent reports this number of seconds when it cannot estimate the time left. */
    private static final long UNKNOWN_ETA = 8_640_000;
    private static final Set<String> DOWNLOADING = Set.of("downloading", "metaDL", "forcedMetaDL", "forcedDL", "stalledDL", "allocating", "queuedDL", "checkingDL", "checkingResumeData");
    private static final Set<String> SEEDING = Set.of("uploading", "stalledUP", "forcedUP", "queuedUP", "checkingUP");
    private static final Set<String> PROBLEMS = Set.of("error", "missingFiles", "unknown");

    /** Version 1 hashes have 40 hex digits and version 2 hashes 64. */
    private static final Pattern TORRENT_HASH = Pattern.compile("[0-9a-fA-F]{40}|[0-9a-fA-F]{64}");

    private final IntegrationHttpClientFactory httpClients;
    private final SessionCache sessions = new SessionCache();

    private String logIn(Integration integration) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("username", String.valueOf(httpClients.getCredential(integration, "username")));
        form.add("password", String.valueOf(httpClients.getCredential(integration, "password")));
        try {
            String cookie = httpClients.getRestClientBuilder(integration).build().post().uri(API + "/auth/login")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().toBodilessEntity().getHeaders().getFirst(HttpHeaders.SET_COOKIE);
            if (cookie == null) {
                throw new IllegalStateException("qBittorrent rejected the username or password.");
            }
            return cookieValue(cookie);
        } catch (HttpClientErrorException e) {
            throw new IllegalStateException("qBittorrent rejected the username or password.");
        } catch (ResourceAccessException e) {
            throw new IllegalStateException("Cannot reach qBittorrent.");
        }
    }

    /** The cookie name depends on the qBittorrent version and port, so it is kept as received. */
    static String cookieValue(String setCookie) {
        int end = setCookie.indexOf(';');
        return end < 0 ? setCookie : setCookie.substring(0, end);
    }

    private <T> T call(Integration integration, Function<RestClient, T> request) {
        return sessions.call(integration, () -> logIn(integration), cookie -> {
            try {
                return request.apply(httpClients.getRestClientBuilder(integration).defaultHeader(HttpHeaders.COOKIE, cookie).build());
            } catch (ResourceAccessException e) {
                throw new IllegalStateException("Cannot reach qBittorrent.");
            }
        });
    }

    private List<Map<String, Object>> torrents(Integration integration, String filter) {
        return call(integration, client -> ApiResponses.getListUnguarded(client, API + "/torrents/info?filter={filter}&sort=added_on&reverse=true", filter));
    }

    /** Opens a session and closes it again, so that testing does not leave sessions behind. */
    /** Numbers recorded every few minutes for the history widget. */
    public Map<String, Double> collectMetrics(Integration integration) {
        Map<String, Object> transfer = call(integration, client -> ApiResponses.getObjectUnguarded(client, API + "/transfer/info"));
        return Map.of("download", decimal(transfer, "dl_info_speed"), "upload", decimal(transfer, "up_info_speed"));
    }

    public void testConnection(Integration integration) {
        String cookie = logIn(integration);
        ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).defaultHeader(HttpHeaders.COOKIE, cookie).build()
                .post().uri(API + "/auth/logout").retrieve().toBodilessEntity());
    }

    /** qBittorrent 5 renamed pause and resume to stop and start, so older versions get the old names. */
    public void setPaused(Integration integration, String hash, boolean paused) {
        if (hash == null || !TORRENT_HASH.matcher(hash).matches()) {
            throw new IllegalStateException("That is not a torrent hash.");
        }
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("hashes", hash);
        call(integration, client -> {
            try {
                return client.post().uri(API + (paused ? "/torrents/stop" : "/torrents/start")).contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().toBodilessEntity();
            } catch (HttpClientErrorException.NotFound e) {
                return client.post().uri(API + (paused ? "/torrents/pause" : "/torrents/resume")).contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().toBodilessEntity();
            }
        });
    }

    public Overview getOverview(Integration integration) {
        String version = call(integration, client -> client.get().uri(API + "/app/version").retrieve().body(String.class));
        Map<String, Object> state = call(integration, client -> ApiResponses.getObjectUnguarded(client, API + "/sync/maindata"));
        return toOverview(version, child(state, "server_state"), child(state, "torrents"));
    }

    public TorrentList getTorrents(Integration integration) {
        return toTorrentList(torrents(integration, "all"));
    }

    public TorrentList getActive(Integration integration) {
        return toTorrentList(torrents(integration, "active"));
    }

    public TorrentList getProblems(Integration integration) {
        return toTorrentList(torrents(integration, "errored"));
    }

    public List<Category> getCategories(Integration integration) {
        return toCategories(torrents(integration, "all"));
    }

    static String groupOf(String state) {
        if (DOWNLOADING.contains(state)) {
            return "downloading";
        }
        if (SEEDING.contains(state)) {
            return "seeding";
        }
        return PROBLEMS.contains(state) ? "problem" : "stopped";
    }

    @SuppressWarnings("unchecked")
    static Overview toOverview(String version, Map<String, Object> server, Map<String, Object> torrents) {
        Map<String, Long> groups = torrents.values().stream()
                .map(torrent -> groupOf(text((Map<String, Object>) torrent, "state")))
                .collect(Collectors.groupingBy(Function.identity(), Collectors.counting()));
        return new Overview(
                version,
                decimal(server, "dl_info_speed"),
                decimal(server, "up_info_speed"),
                torrents.size(),
                groups.getOrDefault("downloading", 0L),
                groups.getOrDefault("seeding", 0L),
                groups.getOrDefault("stopped", 0L),
                groups.getOrDefault("problem", 0L),
                whole(server, "free_space_on_disk"),
                whole(server, "dht_nodes"),
                text(server, "connection_status")
        );
    }

    static TorrentList toTorrentList(List<Map<String, Object>> torrents) {
        return new TorrentList(torrents.size(), torrents.stream().limit(TORRENT_ROWS).map(QBittorrentService::toTorrent).toList());
    }

    private static Torrent toTorrent(Map<String, Object> torrent) {
        long eta = whole(torrent, "eta");
        return new Torrent(
                text(torrent, "name"),
                text(torrent, "state"),
                groupOf(text(torrent, "state")),
                text(torrent, "category"),
                decimal(torrent, "progress") * 100,
                Math.max(whole(torrent, "size"), 0),
                decimal(torrent, "dlspeed"),
                decimal(torrent, "upspeed"),
                eta > 0 && eta < UNKNOWN_ETA ? eta : null,
                decimal(torrent, "ratio"),
                text(torrent, "hash")
        );
    }

    static List<Category> toCategories(List<Map<String, Object>> torrents) {
        return torrents.stream()
                .collect(Collectors.groupingBy(torrent -> {
                    String category = text(torrent, "category");
                    return category == null || category.isEmpty() ? "Uncategorized" : category;
                }))
                .entrySet().stream()
                .map(entry -> new Category(entry.getKey(), entry.getValue().size(), entry.getValue().stream().mapToLong(torrent -> Math.max(whole(torrent, "size"), 0)).sum()))
                .sorted(Comparator.comparingLong(Category::size).reversed().thenComparing(Category::name))
                .toList();
    }
}
