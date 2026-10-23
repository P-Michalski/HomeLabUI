package com.example.backend.application.service.integrations.adguard;

import com.example.backend.application.dto.integrations.adguard.AdGuardStatsDto;
import com.example.backend.application.dto.integrations.adguard.AdGuardStatusDto;
import com.example.backend.application.dto.integrations.adguard.AdGuardUpdateDto;
import com.example.backend.application.dto.integrations.adguard.TopClientDto;
import com.example.backend.domain.integrations.integration.Integration;
import com.fasterxml.jackson.databind.JsonNode;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.*;

@Service
@RequiredArgsConstructor
public class AdGuardService {
    private RestClient buildClient(Integration integration) {
        String authHeader = "Basic " + Base64.getEncoder()
                .encodeToString((integration.getUsername() + ":" + integration.getApiKey()).getBytes());

        return RestClient.builder()
                .baseUrl(integration.getUrl())
                .defaultHeader(HttpHeaders.AUTHORIZATION, authHeader)
                .build();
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

        return new AdGuardStatusDto(
                Boolean.TRUE.equals(response.get("protection_enabled")),
                (String) response.get("version"),
                Boolean.TRUE.equals(response.get("running"))
        );
    }

    public void toggleProtection(Integration integration, boolean enable, long durationMs) {
        // Zmieniamy Map.of na mutowalną HashMapę
        Map<String, Object> body = new HashMap<>();
        body.put("enabled", enable);

        // AdGuard pozwala na duration TYLKO gdy wyłączamy ochronę!
        if (!enable) {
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
    public AdGuardStatsDto getStats(Integration integration) {
        Map<String, Object> response = buildClient(integration)
                .get()
                .uri("/control/stats")
                .retrieve()
                .body(Map.class);

        if (response == null) {
            return new AdGuardStatsDto(0L, 0L);
        }


        Number dnsQueries = (Number) response.getOrDefault("num_dns_queries", 0);
        Number blocked = (Number) response.getOrDefault("num_blocked_filtering", 0);

        return new AdGuardStatsDto(
                dnsQueries.longValue(),
                blocked.longValue()
        );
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

    @SuppressWarnings("unchecked")
    public AdGuardUpdateDto checkUpdates(Integration integration) {
        RestClient client = buildClient(integration);

        AdGuardStatusDto currentStatus = getStatus(integration);
        String currentVersion = currentStatus.version();

        Map<String, Object> versionResponse = client.post()
                .uri("/control/version.json")
                .body(Map.of("recheck_now", true))
                .retrieve()
                .body(Map.class);

        if (versionResponse == null) {
            throw new RuntimeException("Failed to check AdGuard updates");
        }

        String newVersion = (String) versionResponse.get("new_version");
        boolean canAutoUpdate = Boolean.TRUE.equals(versionResponse.get("can_autoupdate"));

        boolean hasUpdate = currentVersion != null && !currentVersion.equals(newVersion);

        return new AdGuardUpdateDto(currentVersion, newVersion, hasUpdate, canAutoUpdate);
    }
}
