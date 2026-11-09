package com.example.backend.application.service.integrations.immich;

import com.example.backend.application.dto.integrations.immich.ImmichDtos.Album;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.Feature;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.Features;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.Library;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.Overview;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.Queue;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.Storage;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.UserUsage;
import com.example.backend.application.dto.integrations.immich.ImmichDtos.VersionStatus;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;

import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class ImmichService {
    private static final String SERVICE_NAME = "Immich";
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };
    private static final Map<String, String> FEATURE_NAMES = featureNames();

    private final IntegrationHttpClientFactory httpClients;

    private static Map<String, String> featureNames() {
        Map<String, String> names = new LinkedHashMap<>();
        names.put("facialRecognition", "Facial recognition");
        names.put("smartSearch", "Smart search");
        names.put("duplicateDetection", "Duplicate detection");
        names.put("ocr", "Text recognition");
        names.put("map", "Map");
        names.put("reverseGeocoding", "Reverse geocoding");
        names.put("trash", "Trash");
        names.put("oauth", "OAuth login");
        names.put("email", "Email");
        return names;
    }

    private Map<String, Object> object(Integration integration, String path) {
        Map<String, Object> body = ApiResponses.guarded(SERVICE_NAME, () ->
                httpClients.getRestClientBuilder(integration).build().get().uri("/api" + path).retrieve().body(OBJECT));
        return body == null ? Map.of() : body;
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        List<Map<String, Object>> body = ApiResponses.guarded(SERVICE_NAME, () ->
                httpClients.getRestClientBuilder(integration).build().get().uri("/api" + path).retrieve().body(LIST));
        return body == null ? List.of() : body;
    }

    public void testConnection(Integration integration) {
        object(integration, "/server/statistics");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/server/about"), object(integration, "/server/statistics"), object(integration, "/server/storage"));
    }

    public Storage getStorage(Integration integration) {
        return toStorage(object(integration, "/server/storage"), object(integration, "/server/statistics"));
    }

    public List<UserUsage> getUsers(Integration integration) {
        return toUsers(object(integration, "/server/statistics"));
    }

    public List<Queue> getQueues(Integration integration) {
        return toQueues(list(integration, "/queues"));
    }

    public VersionStatus getVersion(Integration integration) {
        return toVersion(object(integration, "/server/about"), object(integration, "/server/version-check"));
    }

    public List<Album> getAlbums(Integration integration) {
        return toAlbums(list(integration, "/albums"));
    }

    public List<Library> getLibraries(Integration integration) {
        return list(integration, "/libraries").stream()
                .map(library -> new Library(text(library, "name"), whole(library, "assetCount"),
                        library.get("importPaths") instanceof List<?> paths ? paths.size() : 0, epochSeconds(text(library, "refreshedAt"))))
                .sorted(Comparator.comparing(Library::name))
                .toList();
    }

    public Features getFeatures(Integration integration) {
        return toFeatures(object(integration, "/server/features"));
    }

    static Overview toOverview(Map<String, Object> about, Map<String, Object> statistics, Map<String, Object> storage) {
        return new Overview(text(about, "version"), whole(statistics, "photos"), whole(statistics, "videos"), whole(statistics, "usage"),
                children(statistics, "usageByUser").size(), decimal(storage, "diskUsagePercentage"));
    }

    static Storage toStorage(Map<String, Object> storage, Map<String, Object> statistics) {
        return new Storage(whole(storage, "diskUseRaw"), whole(storage, "diskAvailableRaw"), whole(storage, "diskSizeRaw"),
                decimal(storage, "diskUsagePercentage"), whole(statistics, "usagePhotos"), whole(statistics, "usageVideos"));
    }

    static List<UserUsage> toUsers(Map<String, Object> statistics) {
        return children(statistics, "usageByUser").stream()
                .map(user -> new UserUsage(text(user, "userName"), whole(user, "photos"), whole(user, "videos"), whole(user, "usage"),
                        user.get("quotaSizeInBytes") instanceof Number quota ? quota.longValue() : null))
                .sorted(Comparator.comparing(UserUsage::usage).reversed().thenComparing(UserUsage::name))
                .toList();
    }

    /** Queues with work or failures come first, because those are the ones worth looking at. */
    static List<Queue> toQueues(List<Map<String, Object>> queues) {
        return queues.stream()
                .map(queue -> {
                    Map<String, Object> statistics = child(queue, "statistics");
                    return new Queue(text(queue, "name"), flag(queue, "isPaused"), whole(statistics, "active"),
                            whole(statistics, "waiting"), whole(statistics, "failed"), whole(statistics, "delayed"));
                })
                .sorted(Comparator.comparingLong((Queue queue) -> queue.active() + queue.waiting() + queue.failed()).reversed())
                .toList();
    }

    static VersionStatus toVersion(Map<String, Object> about, Map<String, Object> versionCheck) {
        String current = text(about, "version");
        String latest = text(versionCheck, "releaseVersion");
        return new VersionStatus(current, latest, latest != null && !latest.equals(current), text(about, "versionUrl"));
    }

    static List<Album> toAlbums(List<Map<String, Object>> albums) {
        return albums.stream()
                .map(album -> new Album(text(album, "albumName"), whole(album, "assetCount"), flag(album, "shared"), epochSeconds(text(album, "updatedAt"))))
                .sorted(Comparator.comparing(Album::assets).reversed().thenComparing(Album::name))
                .toList();
    }

    static Features toFeatures(Map<String, Object> features) {
        return new Features(FEATURE_NAMES.entrySet().stream()
                .filter(entry -> features.containsKey(entry.getKey()))
                .map(entry -> new Feature(entry.getValue(), flag(features, entry.getKey())))
                .toList());
    }

    private static Long epochSeconds(String date) {
        try {
            return date == null ? null : OffsetDateTime.parse(date).toEpochSecond();
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
