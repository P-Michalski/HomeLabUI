package com.example.backend.application.service.integrations.adguard;

import com.example.backend.application.dto.integrations.adguard.AdGuardResponseTimeDto;
import com.example.backend.application.dto.integrations.adguard.AdGuardStatsDto;
import com.example.backend.application.dto.integrations.adguard.AdGuardStatusDto;
import com.example.backend.application.dto.integrations.adguard.AdGuardUpdateDto;
import com.example.backend.application.dto.integrations.adguard.TopClientDto;
import com.example.backend.application.dto.integrations.adguard.TopEntryDto;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class AdGuardService {

    private static final Pattern VERSION_PATTERN = Pattern.compile("v?(\\d+)\\.(\\d+)\\.(\\d+)");

    private final IntegrationHttpClientFactory httpClientFactory;
    private final AdGuardReleaseService releaseService;

    private RestClient buildClient(Integration integration) {
        return httpClientFactory.getRestClientBuilder(integration).build();
    }


    @SuppressWarnings("unchecked")
    public AdGuardStatusDto getStatus(Integration integration) {
        Map<String, Object> response = buildClient(integration)
                .get()
                .uri("/control/status")
                .retrieve()
                .body(Map.class);

        if (response == null) {
            throw new RuntimeException("Empty response from AdGuard");
        }

        Number disabledDuration = (Number) response.getOrDefault("protection_disabled_duration", 0);

        return new AdGuardStatusDto(
                Boolean.TRUE.equals(response.get("protection_enabled")),
                disabledDuration.longValue(),
                (String) response.get("version"),
                Boolean.TRUE.equals(response.get("running"))
        );
    }

    public void toggleProtection(Integration integration, boolean enable, long durationMs) {
        // Zmieniamy Map.of na mutowalną HashMapę
        Map<String, Object> body = new HashMap<>();
        body.put("enabled", enable);

        // AdGuard pozwala na duration TYLKO gdy wyłączamy ochronę!
        // Brak duration oznacza wyłączenie bezterminowe.
        if (!enable && durationMs > 0) {
            body.put("duration", durationMs);
        }

        buildClient(integration)
                .post()
                .uri("/control/protection")
                .body(body)
                .retrieve()
                .toBodilessEntity();
    }

    // Nowa metoda do aktualizacji
    public void executeUpdate(Integration integration) {
        buildClient(integration)
                .post()
                .uri("/control/update") // Domyślny endpoint AdGuarda do wywołania update'u
                .retrieve()
                .toBodilessEntity();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> fetchStats(Integration integration) {
        Map<String, Object> response = buildClient(integration)
                .get()
                .uri("/control/stats")
                .retrieve()
                .body(Map.class);

        return response == null ? Map.of() : response;
    }

    private long readCount(Map<String, Object> stats, String field) {
        return ((Number) stats.getOrDefault(field, 0)).longValue();
    }

    /** AdGuard reports these as a list of single-key objects, e.g. [{"example.com": 12}]. */
    @SuppressWarnings("unchecked")
    private Map<String, Number> readRanking(Map<String, Object> stats, String field) {
        List<Map<String, Number>> nodes = (List<Map<String, Number>>) stats.get(field);
        Map<String, Number> ranking = new LinkedHashMap<>();
        if (nodes != null) {
            nodes.forEach(ranking::putAll);
        }
        return ranking;
    }

    public AdGuardStatsDto getStats(Integration integration) {
        Map<String, Object> stats = fetchStats(integration);
        Number avgProcessingSeconds = (Number) stats.getOrDefault("avg_processing_time", 0);

        return new AdGuardStatsDto(
                readCount(stats, "num_dns_queries"),
                readCount(stats, "num_blocked_filtering"),
                readCount(stats, "num_replaced_safebrowsing"),
                readCount(stats, "num_replaced_safesearch"),
                readCount(stats, "num_replaced_parental"),
                avgProcessingSeconds.doubleValue() * 1000
        );
    }

    public List<TopEntryDto> getTopEntries(Integration integration, String statsField) {
        return readRanking(fetchStats(integration), statsField).entrySet().stream()
                .map(entry -> new TopEntryDto(entry.getKey(), entry.getValue().longValue()))
                .sorted(Comparator.comparingLong(TopEntryDto::count).reversed())
                .toList();
    }

    public AdGuardResponseTimeDto getResponseTimes(Integration integration) {
        Map<String, Object> stats = fetchStats(integration);
        Number avgProcessingSeconds = (Number) stats.getOrDefault("avg_processing_time", 0);

        List<AdGuardResponseTimeDto.UpstreamResponseTime> upstreams =
                readRanking(stats, "top_upstreams_avg_time").entrySet().stream()
                        .map(entry -> new AdGuardResponseTimeDto.UpstreamResponseTime(
                                entry.getKey(),
                                entry.getValue().doubleValue() * 1000
                        ))
                        .sorted(Comparator.comparingDouble(AdGuardResponseTimeDto.UpstreamResponseTime::averageMs))
                        .toList();

        return new AdGuardResponseTimeDto(avgProcessingSeconds.doubleValue() * 1000, upstreams);
    }

    @SuppressWarnings("unchecked")
    public List<TopClientDto> getTopClients(Integration integration) {
        RestClient client = buildClient(integration);

        Map<String, Object> statsResponse = client.get().uri("/control/stats").retrieve().body(Map.class);
        Map<String, Object> clientsResponse = client.get().uri("/control/clients").retrieve().body(Map.class);

        Map<String, String> ipToNameMap = new HashMap<>();

        if (clientsResponse != null) {
            List<Map<String, Object>> clients = (List<Map<String, Object>>) clientsResponse.get("clients");
            if (clients != null) {
                for (Map<String, Object> c : clients) {
                    String name = (String) c.get("name");
                    List<String> ids = (List<String>) c.get("ids");
                    if (ids != null) {
                        for (String id : ids) {
                            ipToNameMap.put(id, name);
                        }
                    }
                }
            }

            List<Map<String, Object>> autoClients = (List<Map<String, Object>>) clientsResponse.get("auto_clients");
            if (autoClients != null) {
                for (Map<String, Object> c : autoClients) {
                    ipToNameMap.put((String) c.get("ip"), (String) c.get("name"));
                }
            }
        }

        List<TopClientDto> topClients = new ArrayList<>();

        if (statsResponse != null) {
            List<Map<String, Number>> topClientsList = (List<Map<String, Number>>) statsResponse.get("top_clients");
            if (topClientsList != null) {
                for (Map<String, Number> node : topClientsList) {
                    for (Map.Entry<String, Number> entry : node.entrySet()) {
                        String ip = entry.getKey();
                        int count = entry.getValue().intValue();
                        String name = ipToNameMap.getOrDefault(ip, "Unknown Device");
                        topClients.add(new TopClientDto(ip, name, count));
                    }
                }
            }
        }

        return topClients;
    }

    public AdGuardUpdateDto checkUpdates(Integration integration) {
        String currentVersion = getStatus(integration).version();
        Map<String, Object> versionResponse = fetchVersionInfo(integration, false);

        if (Boolean.TRUE.equals(versionResponse.get("disabled"))) {
            String latestVersion = releaseService.getLatestVersion();
            return new AdGuardUpdateDto(
                    currentVersion,
                    latestVersion,
                    isNewerVersion(latestVersion, currentVersion),
                    false,
                    true
            );
        }

        String newVersion = (String) versionResponse.get("new_version");
        boolean canAutoUpdate = Boolean.TRUE.equals(versionResponse.get("can_autoupdate"));

        return new AdGuardUpdateDto(
                currentVersion,
                newVersion,
                isNewerVersion(newVersion, currentVersion),
                canAutoUpdate,
                false
        );
    }

    /** Makes AdGuard refresh its cached update information from the update server. */
    public void recheckUpdates(Integration integration) {
        fetchVersionInfo(integration, true);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> fetchVersionInfo(Integration integration, boolean recheckNow) {
        Map<String, Object> versionResponse = buildClient(integration)
                .post()
                .uri("/control/version.json")
                .body(Map.of("recheck_now", recheckNow))
                .retrieve()
                .body(Map.class);

        if (versionResponse == null) {
            throw new RuntimeException("Failed to check AdGuard updates");
        }

        return versionResponse;
    }

    static boolean isNewerVersion(String candidate, String current) {
        if (candidate == null || candidate.isBlank() || current == null) {
            return false;
        }

        Matcher candidateParts = VERSION_PATTERN.matcher(candidate);
        Matcher currentParts = VERSION_PATTERN.matcher(current);
        if (!candidateParts.lookingAt() || !currentParts.lookingAt()) {
            return !candidate.equals(current);
        }

        for (int group = 1; group <= 3; group++) {
            int difference = Integer.compare(
                    Integer.parseInt(candidateParts.group(group)),
                    Integer.parseInt(currentParts.group(group))
            );
            if (difference != 0) {
                return difference > 0;
            }
        }
        return false;
    }
}
