package com.example.backend.application.service.integrations.transmission;

import com.example.backend.application.dto.integrations.transmission.TransmissionDtos.Label;
import com.example.backend.application.dto.integrations.transmission.TransmissionDtos.Overview;
import com.example.backend.application.dto.integrations.transmission.TransmissionDtos.Torrent;
import com.example.backend.application.dto.integrations.transmission.TransmissionDtos.TorrentList;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class TransmissionService {
    private static final String SERVICE_NAME = "Transmission";
    private static final String RPC_PATH = "/transmission/rpc";
    private static final String SESSION_HEADER = "X-Transmission-Session-Id";
    private static final int TORRENT_ROWS = 200;
    private static final long STOPPED = 0;
    private static final long DOWNLOADING_LAST = 4;
    private static final List<String> TORRENT_FIELDS = List.of("name", "status", "percentDone", "rateDownload", "rateUpload", "eta", "sizeWhenDone", "uploadRatio", "error", "errorString", "labels", "addedDate");
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;

    /**
     * Transmission answers the first request with 409 and the session id to use, as a protection against
     * cross-site requests. The id is simply requested again each time, which costs one small extra call.
     */
    private Map<String, Object> call(Integration integration, String method, Map<String, Object> arguments) {
        RestClient client = httpClients.getRestClientBuilder(integration).build();
        Map<String, Object> request = Map.of("method", method, "arguments", arguments);
        return ApiResponses.guarded(SERVICE_NAME, () -> {
            try {
                return client.post().uri(RPC_PATH).contentType(MediaType.APPLICATION_JSON).body(request).retrieve().body(OBJECT);
            } catch (HttpClientErrorException.Conflict e) {
                String session = e.getResponseHeaders() == null ? "" : String.valueOf(e.getResponseHeaders().getFirst(SESSION_HEADER));
                return client.post().uri(RPC_PATH).header(SESSION_HEADER, session).contentType(MediaType.APPLICATION_JSON).body(request).retrieve().body(OBJECT);
            }
        });
    }

    private Map<String, Object> arguments(Integration integration, String method, Map<String, Object> arguments) {
        Map<String, Object> response = call(integration, method, arguments);
        if (response == null || !"success".equals(text(response, "result"))) {
            throw new IllegalStateException("Transmission could not answer the request.");
        }
        return child(response, "arguments");
    }

    private List<Map<String, Object>> torrents(Integration integration) {
        return children(arguments(integration, "torrent-get", Map.of("fields", TORRENT_FIELDS)), "torrents");
    }

    public void testConnection(Integration integration) {
        arguments(integration, "session-get", Map.of("fields", List.of("version")));
    }

    /** The download folder may not exist yet on a new installation, and then the free space stays unknown. */
    private Long freeSpace(Integration integration, String folder) {
        Map<String, Object> response = call(integration, "free-space", Map.of("path", String.valueOf(folder)));
        long bytes = response == null ? -1 : whole(child(response, "arguments"), "size-bytes");
        return bytes < 0 ? null : bytes;
    }

    public Overview getOverview(Integration integration) {
        Map<String, Object> session = arguments(integration, "session-get", Map.of("fields", List.of("version", "download-dir")));
        return toOverview(text(session, "version"), arguments(integration, "session-stats", Map.of()), torrents(integration), freeSpace(integration, text(session, "download-dir")));
    }

    public TorrentList getTorrents(Integration integration) {
        return toTorrentList(toTorrents(torrents(integration)));
    }

    public TorrentList getActive(Integration integration) {
        return toTorrentList(toTorrents(torrents(integration)).stream().filter(torrent -> torrent.downloadRate() > 0 || torrent.uploadRate() > 0).toList());
    }

    public TorrentList getProblems(Integration integration) {
        return toTorrentList(toTorrents(torrents(integration)).stream().filter(torrent -> "problem".equals(torrent.group())).toList());
    }

    public List<Label> getLabels(Integration integration) {
        return toLabels(toTorrents(torrents(integration)));
    }

    static String groupOf(long status, long error) {
        if (error != 0) {
            return "problem";
        }
        if (status == STOPPED) {
            return "stopped";
        }
        return status <= DOWNLOADING_LAST ? "downloading" : "seeding";
    }

    static Overview toOverview(String version, Map<String, Object> stats, List<Map<String, Object>> torrents, Long freeSpace) {
        Map<String, Long> groups = toTorrents(torrents).stream().collect(Collectors.groupingBy(Torrent::group, Collectors.counting()));
        return new Overview(version, decimal(stats, "downloadSpeed"), decimal(stats, "uploadSpeed"), torrents.size(),
                groups.getOrDefault("downloading", 0L), groups.getOrDefault("seeding", 0L), groups.getOrDefault("stopped", 0L), groups.getOrDefault("problem", 0L), freeSpace);
    }

    /** The newest torrents come first. */
    static List<Torrent> toTorrents(List<Map<String, Object>> torrents) {
        return torrents.stream()
                .sorted(Comparator.comparingLong((Map<String, Object> torrent) -> whole(torrent, "addedDate")).reversed())
                .map(torrent -> {
                    long eta = whole(torrent, "eta");
                    String error = text(torrent, "errorString");
                    return new Torrent(
                            text(torrent, "name"),
                            groupOf(whole(torrent, "status"), whole(torrent, "error")),
                            torrent.get("labels") instanceof List<?> labels ? labels.stream().map(String::valueOf).toList() : List.of(),
                            decimal(torrent, "percentDone") * 100,
                            whole(torrent, "sizeWhenDone"),
                            decimal(torrent, "rateDownload"),
                            decimal(torrent, "rateUpload"),
                            eta > 0 ? eta : null,
                            Math.max(decimal(torrent, "uploadRatio"), 0),
                            error == null || error.isEmpty() ? null : error
                    );
                })
                .toList();
    }

    static TorrentList toTorrentList(List<Torrent> torrents) {
        return new TorrentList(torrents.size(), torrents.stream().limit(TORRENT_ROWS).toList());
    }

    /** A torrent with several labels counts towards each of them. */
    static List<Label> toLabels(List<Torrent> torrents) {
        Map<String, List<Torrent>> grouped = new TreeMap<>();
        for (Torrent torrent : torrents) {
            for (String label : torrent.labels().isEmpty() ? List.of("No label") : torrent.labels()) {
                grouped.computeIfAbsent(label, key -> new ArrayList<>()).add(torrent);
            }
        }
        return grouped.entrySet().stream()
                .map(entry -> new Label(entry.getKey(), entry.getValue().size(), entry.getValue().stream().mapToLong(Torrent::size).sum()))
                .sorted(Comparator.comparingLong(Label::size).reversed())
                .toList();
    }
}
