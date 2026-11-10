package com.example.backend.application.service.integrations.jellyfin;

import com.example.backend.application.dto.integrations.jellyfin.JellyfinDtos.Activity;
import com.example.backend.application.dto.integrations.jellyfin.JellyfinDtos.LibraryFolder;
import com.example.backend.application.dto.integrations.jellyfin.JellyfinDtos.MediaItem;
import com.example.backend.application.dto.integrations.jellyfin.JellyfinDtos.Overview;
import com.example.backend.application.dto.integrations.jellyfin.JellyfinDtos.Stream;
import com.example.backend.application.dto.integrations.jellyfin.JellyfinDtos.Task;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class JellyfinService {
    private static final String SERVICE_NAME = "Jellyfin";
    private static final int RECENT_ITEMS = 15;
    private static final int ACTIVITY_ENTRIES = 30;

    private final IntegrationHttpClientFactory httpClients;

    /** Jellyfin only accepted the key in its own form of the Authorization header when tested. */
    private RestClient client(Integration integration) {
        String key = httpClients.getCredential(integration, "headerValue");
        return httpClients.getRestClientBuilder(integration)
                .defaultHeaders(headers -> headers.set(HttpHeaders.AUTHORIZATION, "MediaBrowser Token=\"" + key + "\""))
                .build();
    }

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, client(integration), path, variables);
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        return ApiResponses.getList(SERVICE_NAME, client(integration), path);
    }

    /** Numbers recorded every few minutes for the history widget. */
    public Map<String, Double> collectMetrics(Integration integration) {
        return Map.of("playing", (double) toStreams(list(integration, "/Sessions")).size());
    }

    public void testConnection(Integration integration) {
        object(integration, "/System/Info");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/System/Info"), object(integration, "/Items/Counts"), toStreams(list(integration, "/Sessions")).size());
    }

    public List<Stream> getNowPlaying(Integration integration) {
        return toStreams(list(integration, "/Sessions"));
    }

    public List<LibraryFolder> getLibraries(Integration integration) {
        return toLibraries(list(integration, "/Library/VirtualFolders"));
    }

    public List<MediaItem> getRecentlyAdded(Integration integration) {
        return toMediaItems(children(object(integration,
                "/Items?Recursive=true&SortBy=DateCreated&SortOrder=Descending&IncludeItemTypes=Movie,Episode,Audio&Fields=DateCreated&Limit={limit}", RECENT_ITEMS), "Items"));
    }

    public List<Activity> getActivity(Integration integration) {
        return children(object(integration, "/System/ActivityLog/Entries?limit={limit}", ACTIVITY_ENTRIES), "Items").stream()
                .map(entry -> new Activity(text(entry, "Name"), text(entry, "Severity"), epochSeconds(text(entry, "Date"))))
                .toList();
    }

    public List<Task> getTasks(Integration integration) {
        return toTasks(list(integration, "/ScheduledTasks?isHidden=false"));
    }

    static Overview toOverview(Map<String, Object> system, Map<String, Object> counts, long playing) {
        return new Overview(
                text(system, "ServerName"),
                text(system, "Version"),
                flag(system, "HasUpdateAvailable"),
                flag(system, "HasPendingRestart"),
                whole(counts, "MovieCount"),
                whole(counts, "SeriesCount"),
                whole(counts, "EpisodeCount"),
                whole(counts, "SongCount"),
                playing
        );
    }

    /** Sessions also cover idle apps, so only the ones playing something are kept. */
    static List<Stream> toStreams(List<Map<String, Object>> sessions) {
        return sessions.stream()
                .filter(session -> session.get("NowPlayingItem") != null)
                .map(session -> {
                    Map<String, Object> item = child(session, "NowPlayingItem");
                    Map<String, Object> state = child(session, "PlayState");
                    double runtime = decimal(item, "RunTimeTicks");
                    return new Stream(titleOf(item), text(session, "UserName"), text(session, "DeviceName"), flag(state, "IsPaused"), text(state, "PlayMethod"),
                            runtime > 0 ? Math.min(decimal(state, "PositionTicks") / runtime * 100, 100) : 0);
                })
                .toList();
    }

    private static String titleOf(Map<String, Object> item) {
        String series = text(item, "SeriesName");
        return series == null ? text(item, "Name") : series + " · " + text(item, "Name");
    }

    static List<LibraryFolder> toLibraries(List<Map<String, Object>> folders) {
        return folders.stream()
                .map(folder -> new LibraryFolder(text(folder, "Name"), text(folder, "CollectionType"),
                        folder.get("Locations") instanceof List<?> locations ? locations.stream().map(String::valueOf).toList() : List.of()))
                .toList();
    }

    static List<MediaItem> toMediaItems(List<Map<String, Object>> items) {
        return items.stream()
                .map(item -> new MediaItem(titleOf(item), text(item, "Type"), text(item, "ProductionYear"), epochSeconds(text(item, "DateCreated"))))
                .toList();
    }

    /** Running tasks come first, then failed ones, then the rest by name. */
    static List<Task> toTasks(List<Map<String, Object>> tasks) {
        return tasks.stream()
                .map(task -> {
                    Map<String, Object> last = child(task, "LastExecutionResult");
                    return new Task(text(task, "Name"), text(task, "Category"), text(task, "State"),
                            task.get("CurrentProgressPercentage") instanceof Number percent ? percent.doubleValue() : null,
                            text(last, "Status"), epochSeconds(text(last, "EndTimeUtc")), text(last, "ErrorMessage"));
                })
                .sorted(Comparator.comparing((Task task) -> "Idle".equals(task.state()))
                        .thenComparing(task -> task.lastResult() == null || "Completed".equals(task.lastResult()))
                        .thenComparing(Task::name))
                .toList();
    }
}
