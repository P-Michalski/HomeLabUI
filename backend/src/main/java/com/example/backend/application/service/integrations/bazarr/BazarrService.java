package com.example.backend.application.service.integrations.bazarr;

import com.example.backend.application.dto.integrations.bazarr.BazarrDtos.Overview;
import com.example.backend.application.dto.integrations.bazarr.BazarrDtos.Wanted;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.integrations.core.Versions;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.*;
import java.util.stream.Stream;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Bazarr: subtitles for the series of Sonarr and the movies of Radarr. Reads its API with the API key from
 * Settings → General, in the X-API-KEY header. Administrators can start the search for missing subtitles.
 */
@Service
@RequiredArgsConstructor
public class BazarrService {
    private static final String SERVICE_NAME = "Bazarr";
    static final int WANTED = 50;
    /** Bazarr's tasks that search for every missing subtitle. */
    private static final List<String> SEARCH_TASKS = List.of("wanted_search_missing_subtitles_series", "wanted_search_missing_subtitles_movies");

    private final IntegrationHttpClientFactory httpClients;

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    private Map<String, Object> get(Integration integration, String path) {
        return ApiResponses.getObject(SERVICE_NAME, client(integration), path);
    }

    public void testConnection(Integration integration) {
        get(integration, "/api/system/status");
    }

    public Overview getOverview(Integration integration) {
        Map<String, Object> status = child(get(integration, "/api/system/status"), "data");
        Map<String, Object> badges = get(integration, "/api/badges");
        List<String> health = children(get(integration, "/api/system/health"), "data").stream()
                .map(issue -> Stream.of(text(issue, "object"), text(issue, "issue")).filter(Objects::nonNull).reduce((a, b) -> a + ": " + b).orElse(""))
                .filter(text -> !text.isBlank()).toList();
        long series = ApiResponses.whole(get(integration, "/api/series?start=0&length=1"), "total");
        long movies = ApiResponses.whole(get(integration, "/api/movies?start=0&length=1"), "total");
        String latest = latestRelease(children(get(integration, "/api/system/releases"), "data"));
        return toOverview(status, badges, health, series, movies, latest);
    }

    public List<Wanted> getWanted(Integration integration) {
        List<Wanted> wanted = new ArrayList<>(toWantedEpisodes(children(get(integration, "/api/episodes/wanted?start=0&length=" + WANTED), "data")));
        wanted.addAll(toWantedMovies(children(get(integration, "/api/movies/wanted?start=0&length=" + WANTED), "data")));
        return wanted;
    }

    /** Starts Bazarr's searches for all missing subtitles; they run in the background. */
    public void searchMissing(Integration integration) {
        for (String task : SEARCH_TASKS) {
            ApiResponses.guarded(SERVICE_NAME, () -> client(integration).post().uri("/api/system/tasks?taskid={task}", task)
                    .retrieve().toBodilessEntity());
        }
    }

    static Overview toOverview(Map<String, Object> status, Map<String, Object> badges, List<String> health, long series,
                               long movies, String latest) {
        String version = text(status, "bazarr_version");
        return new Overview(version, latest, Versions.isNewer(latest, version), series, movies,
                ApiResponses.whole(badges, "episodes"), ApiResponses.whole(badges, "movies"), ApiResponses.whole(badges, "providers"),
                link(status, badges, "sonarr"), link(status, badges, "radarr"), health);
    }

    /** The live link to Sonarr or Radarr; null when Bazarr does not use it (it then reports no version for it). */
    private static String link(Map<String, Object> status, Map<String, Object> badges, String service) {
        String version = text(status, service + "_version");
        String signalr = text(badges, service + "_signalr");
        return version == null || version.isBlank() ? null : signalr;
    }

    /** The newest release that is not a pre-release, without its "v". */
    static String latestRelease(List<Map<String, Object>> releases) {
        return releases.stream().filter(release -> !Boolean.TRUE.equals(release.get("prerelease")))
                .map(release -> text(release, "name")).filter(Objects::nonNull)
                .map(name -> name.replaceFirst("^v", "")).findFirst().orElse(null);
    }

    static List<Wanted> toWantedEpisodes(List<Map<String, Object>> episodes) {
        return episodes.stream().map(episode -> new Wanted("EPISODE", text(episode, "seriesTitle"), text(episode, "episode_number"),
                text(episode, "episodeTitle"), languages(episode))).toList();
    }

    static List<Wanted> toWantedMovies(List<Map<String, Object>> movies) {
        return movies.stream().map(movie -> new Wanted("MOVIE", text(movie, "title"), null, null, languages(movie))).toList();
    }

    private static List<String> languages(Map<String, Object> item) {
        return children(item, "missing_subtitles").stream().map(language -> text(language, "name")).filter(Objects::nonNull).toList();
    }
}
