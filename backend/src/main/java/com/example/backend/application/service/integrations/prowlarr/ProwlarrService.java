package com.example.backend.application.service.integrations.prowlarr;

import com.example.backend.application.dto.integrations.prowlarr.ProwlarrDtos.Application;
import com.example.backend.application.dto.integrations.prowlarr.ProwlarrDtos.HealthIssue;
import com.example.backend.application.dto.integrations.prowlarr.ProwlarrDtos.HistoryEntry;
import com.example.backend.application.dto.integrations.prowlarr.ProwlarrDtos.Indexer;
import com.example.backend.application.dto.integrations.prowlarr.ProwlarrDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class ProwlarrService {
    private static final String SERVICE_NAME = "Prowlarr";
    private static final String API = "/api/v1";
    private static final int HISTORY_ENTRIES = 30;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path, variables);
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path);
    }

    public void testConnection(Integration integration) {
        object(integration, "/system/status");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(text(object(integration, "/system/status"), "version"), getIndexers(integration), list(integration, "/applications").size(), list(integration, "/health").size());
    }

    public List<Indexer> getIndexers(Integration integration) {
        return toIndexers(list(integration, "/indexer"), children(object(integration, "/indexerstats"), "indexers"));
    }

    public List<Application> getApplications(Integration integration) {
        return list(integration, "/applications").stream()
                .map(application -> new Application(text(application, "name"), text(application, "implementationName"), text(application, "syncLevel")))
                .sorted(Comparator.comparing(Application::name))
                .toList();
    }

    public List<HistoryEntry> getHistory(Integration integration) {
        return toHistory(children(object(integration, "/history?pageSize={size}", HISTORY_ENTRIES), "records"), list(integration, "/indexer"));
    }

    public List<HealthIssue> getHealth(Integration integration) {
        return list(integration, "/health").stream()
                .map(issue -> new HealthIssue(text(issue, "type"), text(issue, "message")))
                .sorted(Comparator.comparing(issue -> !"error".equals(issue.level())))
                .toList();
    }

    static Overview toOverview(String version, List<Indexer> indexers, long applications, long healthIssues) {
        return new Overview(
                version,
                indexers.size(),
                indexers.stream().filter(Indexer::enabled).count(),
                indexers.stream().mapToLong(Indexer::queries).sum(),
                indexers.stream().mapToLong(Indexer::grabs).sum(),
                indexers.stream().mapToLong(Indexer::failed).sum(),
                applications,
                healthIssues
        );
    }

    /** Indexers with failures come first, because those are the ones that need looking at. */
    static List<Indexer> toIndexers(List<Map<String, Object>> indexers, List<Map<String, Object>> statistics) {
        Map<Long, Map<String, Object>> statsById = statistics.stream().collect(Collectors.toMap(entry -> whole(entry, "indexerId"), Function.identity(), (a, b) -> a));
        return indexers.stream()
                .map(indexer -> {
                    Map<String, Object> stats = statsById.getOrDefault(whole(indexer, "id"), Map.of());
                    return new Indexer(text(indexer, "name"), text(indexer, "protocol"), text(indexer, "privacy"), flag(indexer, "enable"),
                            whole(stats, "numberOfQueries"), whole(stats, "numberOfGrabs"), whole(stats, "numberOfFailedQueries") + whole(stats, "numberOfFailedGrabs"), whole(stats, "averageResponseTime"));
                })
                .sorted(Comparator.comparingLong(Indexer::failed).reversed().thenComparing(Indexer::name))
                .toList();
    }

    static List<HistoryEntry> toHistory(List<Map<String, Object>> records, List<Map<String, Object>> indexers) {
        Map<Long, String> names = indexers.stream().collect(Collectors.toMap(indexer -> whole(indexer, "id"), indexer -> String.valueOf(text(indexer, "name")), (a, b) -> a));
        return records.stream()
                .map(entry -> new HistoryEntry(names.get(whole(entry, "indexerId")), text(entry, "eventType"), text(child(entry, "data"), "query"), flag(entry, "successful"), epochSeconds(text(entry, "date"))))
                .toList();
    }
}
