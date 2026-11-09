package com.example.backend.application.service.integrations.arr;

import com.example.backend.application.dto.integrations.arr.ArrDtos.Disk;
import com.example.backend.application.dto.integrations.arr.ArrDtos.HealthIssue;
import com.example.backend.application.dto.integrations.arr.ArrDtos.Library;
import com.example.backend.application.dto.integrations.arr.ArrDtos.LibraryItem;
import com.example.backend.application.dto.integrations.arr.ArrDtos.Missing;
import com.example.backend.application.dto.integrations.arr.ArrDtos.Overview;
import com.example.backend.application.dto.integrations.arr.ArrDtos.QueueItem;
import com.example.backend.application.dto.integrations.arr.ArrDtos.Scheduled;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

/** Sonarr and Radarr share one API design, and differ mainly in what a library item is. */
@Service
@RequiredArgsConstructor
public class ArrService {
    public enum Kind {
        SONARR("Sonarr", "series"),
        RADARR("Radarr", "movie");

        final String label;
        final String library;

        Kind(String label, String library) {
            this.label = label;
            this.library = library;
        }
    }

    private static final String API = "/api/v3";
    private static final int PAGE_SIZE = 50;
    private static final int LIBRARY_ROWS = 200;
    private static final int UPCOMING_DAYS = 30;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Kind kind, Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(kind.label, httpClients.getRestClientBuilder(integration).build(), API + path, variables);
    }

    private List<Map<String, Object>> list(Kind kind, Integration integration, String path, Object... variables) {
        return ApiResponses.getList(kind.label, httpClients.getRestClientBuilder(integration).build(), API + path, variables);
    }

    public void testConnection(Kind kind, Integration integration) {
        object(kind, integration, "/system/status");
    }

    public Overview getOverview(Kind kind, Integration integration) {
        return toOverview(kind, text(object(kind, integration, "/system/status"), "version"), list(kind, integration, "/" + kind.library),
                whole(object(kind, integration, "/wanted/missing?pageSize=1"), "totalRecords"),
                whole(object(kind, integration, "/queue?pageSize=1"), "totalRecords"),
                list(kind, integration, "/health").size());
    }

    public Library getLibrary(Kind kind, Integration integration) {
        return toLibrary(kind, list(kind, integration, "/" + kind.library));
    }

    public List<QueueItem> getQueue(Kind kind, Integration integration) {
        String extra = kind == Kind.SONARR ? "&includeSeries=true&includeEpisode=true" : "&includeMovie=true";
        return toQueue(children(object(kind, integration, "/queue?pageSize={size}" + extra, PAGE_SIZE), "records"));
    }

    public List<Scheduled> getUpcoming(Kind kind, Integration integration) {
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        String extra = kind == Kind.SONARR ? "&includeSeries=true" : "";
        return toUpcoming(kind, list(kind, integration, "/calendar?start={start}&end={end}" + extra, today, today.plusDays(UPCOMING_DAYS)), Instant.now().getEpochSecond());
    }

    public Missing getMissing(Kind kind, Integration integration) {
        String extra = kind == Kind.SONARR ? "&includeSeries=true" : "";
        return toMissing(kind, object(kind, integration, "/wanted/missing?pageSize={size}&sortDirection=descending" + extra, PAGE_SIZE));
    }

    public List<HealthIssue> getHealth(Kind kind, Integration integration) {
        return toHealth(list(kind, integration, "/health"));
    }

    public List<Disk> getDisks(Kind kind, Integration integration) {
        return toDisks(list(kind, integration, "/diskspace"));
    }

    static Overview toOverview(Kind kind, String version, List<Map<String, Object>> library, long missing, long queued, long healthIssues) {
        return new Overview(version, library.size(), library.stream().filter(item -> flag(item, "monitored")).count(), missing, queued, healthIssues,
                library.stream().mapToLong(item -> size(kind, item)).sum());
    }

    static Library toLibrary(Kind kind, List<Map<String, Object>> library) {
        List<LibraryItem> items = library.stream()
                .sorted(Comparator.comparing(item -> String.valueOf(text(item, "sortTitle"))))
                .limit(LIBRARY_ROWS)
                .map(item -> kind == Kind.SONARR ? series(item) : movie(item))
                .toList();
        return new Library(library.size(), items);
    }

    private static LibraryItem series(Map<String, Object> series) {
        Map<String, Object> statistics = child(series, "statistics");
        long seasons = whole(statistics, "seasonCount");
        return new LibraryItem(text(series, "title"), seasons + (seasons == 1 ? " season" : " seasons"), flag(series, "monitored"), decimal(statistics, "percentOfEpisodes"), whole(statistics, "sizeOnDisk"));
    }

    private static LibraryItem movie(Map<String, Object> movie) {
        return new LibraryItem(text(movie, "title"), text(movie, "year"), flag(movie, "monitored"), flag(movie, "hasFile") ? 100 : 0, whole(movie, "sizeOnDisk"));
    }

    private static long size(Kind kind, Map<String, Object> item) {
        return kind == Kind.SONARR ? whole(child(item, "statistics"), "sizeOnDisk") : whole(item, "sizeOnDisk");
    }

    static List<QueueItem> toQueue(List<Map<String, Object>> records) {
        return records.stream()
                .map(record -> {
                    double size = decimal(record, "size");
                    double percent = size > 0 ? (size - decimal(record, "sizeleft")) / size * 100 : 0;
                    return new QueueItem(text(record, "title"), text(record, "status"), percent, text(record, "timeleft"), (long) size);
                })
                .toList();
    }

    static List<Scheduled> toUpcoming(Kind kind, List<Map<String, Object>> entries, long now) {
        return entries.stream()
                .map(entry -> kind == Kind.SONARR
                        ? episode(entry, epochSeconds(text(entry, "airDateUtc")))
                        : new Scheduled(text(entry, "title"), text(entry, "year"), nextRelease(entry, now), flag(entry, "hasFile")))
                .sorted(Comparator.comparing(Scheduled::date, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    private static Scheduled episode(Map<String, Object> episode, Long date) {
        String number = String.format(Locale.ROOT, "S%02dE%02d", whole(episode, "seasonNumber"), whole(episode, "episodeNumber"));
        String series = text(child(episode, "series"), "title");
        return new Scheduled(series == null ? text(episode, "title") : series, number + " · " + text(episode, "title"), date, flag(episode, "hasFile"));
    }

    /** A movie has separate cinema, digital and disc dates, and the calendar returns it for any of them. */
    private static Long nextRelease(Map<String, Object> movie, long now) {
        return Stream.of("inCinemas", "digitalRelease", "physicalRelease")
                .map(field -> epochSeconds(text(movie, field)))
                .filter(Objects::nonNull)
                .filter(date -> date >= now)
                .min(Comparator.naturalOrder())
                .orElse(null);
    }

    static Missing toMissing(Kind kind, Map<String, Object> page) {
        List<Scheduled> items = children(page, "records").stream()
                .map(entry -> kind == Kind.SONARR
                        ? episode(entry, epochSeconds(text(entry, "airDateUtc")))
                        : new Scheduled(text(entry, "title"), text(entry, "year"), null, false))
                .toList();
        return new Missing(whole(page, "totalRecords"), items);
    }

    /** Errors come before warnings. */
    static List<HealthIssue> toHealth(List<Map<String, Object>> issues) {
        return issues.stream()
                .map(issue -> new HealthIssue(text(issue, "type"), text(issue, "source"), text(issue, "message")))
                .sorted(Comparator.comparing(issue -> !"error".equals(issue.level())))
                .toList();
    }

    /** Several mount points of one disk report the same space, so it is listed once under its shortest path. */
    static List<Disk> toDisks(List<Map<String, Object>> disks) {
        return disks.stream()
                .map(disk -> new Disk(text(disk, "path"), whole(disk, "freeSpace"), whole(disk, "totalSpace")))
                .filter(disk -> disk.total() > 0)
                .collect(Collectors.toMap(disk -> disk.free() + "/" + disk.total(), disk -> disk, (a, b) -> a.path().length() <= b.path().length() ? a : b, LinkedHashMap::new))
                .values().stream()
                .sorted(Comparator.comparing(Disk::path))
                .toList();
    }
}
