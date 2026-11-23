package com.example.backend.application.service.integrations.beszel;

import com.example.backend.application.dto.integrations.beszel.BeszelDtos.Alert;
import com.example.backend.application.dto.integrations.beszel.BeszelDtos.Container;
import com.example.backend.application.dto.integrations.beszel.BeszelDtos.Overview;
import com.example.backend.application.dto.integrations.beszel.BeszelDtos.SystemInfo;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.integrations.core.SessionCache;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.util.*;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Beszel, a light server monitor: a hub that collects CPU, memory, disk and container use from small agents on
 * each machine. The hub is PocketBase, so the app signs in as a Beszel user (email and password) and reads its
 * collections; only the machines shared with that user are seen. The session is reused until PocketBase
 * refuses it, then the app signs in again.
 */
@Service
@RequiredArgsConstructor
public class BeszelService {
    private static final String SERVICE_NAME = "Beszel";
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };
    private static final List<String> STATUS_ORDER = List.of("down", "pending", "paused", "up");
    /** Containers listed at most, the busiest first. */
    static final int CONTAINERS = 40;

    private final IntegrationHttpClientFactory httpClients;
    private final SessionCache sessions = new SessionCache();

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    private String logIn(Integration integration) {
        Map<String, String> login = Map.of(
                "identity", String.valueOf(httpClients.getCredential(integration, "username")),
                "password", String.valueOf(httpClients.getCredential(integration, "password")));
        Map<String, Object> response;
        try {
            response = client(integration).post().uri("/api/collections/users/auth-with-password")
                    .contentType(MediaType.APPLICATION_JSON).body(login).retrieve().body(OBJECT);
        } catch (HttpClientErrorException e) {
            throw new IntegrationCallException("Beszel rejected the email or password.", IntegrationCallException.Reason.AUTH);
        }
        if (response == null || text(response, "token") == null) {
            throw new IntegrationCallException("Beszel did not return a session.", IntegrationCallException.Reason.BAD_RESPONSE);
        }
        return text(response, "token");
    }

    private Map<String, Object> get(Integration integration, String path) {
        return ApiResponses.guarded(SERVICE_NAME, () -> sessions.call(integration, () -> logIn(integration), token ->
                Objects.requireNonNullElse(client(integration).get().uri(path).header("Authorization", token)
                        .retrieve().body(OBJECT), Map.<String, Object>of())));
    }

    private List<Map<String, Object>> records(Integration integration, String collection, String query) {
        return children(get(integration, "/api/collections/" + collection + "/records?perPage=500" + query), "items");
    }

    private String hubVersion(Integration integration) {
        return text(get(integration, "/api/beszel/getkey"), "v");
    }

    public void testConnection(Integration integration) {
        records(integration, "systems", "");
    }

    public Overview getOverview(Integration integration) {
        String hub = hubVersion(integration);
        List<SystemInfo> systems = toSystems(records(integration, "systems", "&sort=name"), hub);
        long triggered = records(integration, "alerts", "&filter=(triggered=true)").size();
        return toOverview(systems, triggered, hub);
    }

    public List<SystemInfo> getSystems(Integration integration) {
        return toSystems(records(integration, "systems", "&sort=name"), hubVersion(integration));
    }

    public List<Container> getContainers(Integration integration) {
        List<Map<String, Object>> systems = records(integration, "systems", "");
        // One sample a minute per machine; the newest few hundred hold the latest one of each.
        return toContainers(systems, records(integration, "container_stats", "&sort=-created&fields=system,stats,created"));
    }

    public List<Alert> getAlerts(Integration integration) {
        return toAlerts(records(integration, "systems", ""), records(integration, "alerts", ""));
    }

    static List<SystemInfo> toSystems(List<Map<String, Object>> systems, String hubVersion) {
        return systems.stream().map(system -> {
            Map<String, Object> info = child(system, "info");
            String agent = text(info, "v");
            List<Double> load = info.get("la") instanceof List<?> values
                    ? values.stream().filter(Number.class::isInstance).map(value -> ((Number) value).doubleValue()).toList()
                    : List.of();
            return new SystemInfo(text(system, "id"), text(system, "name"), text(system, "host"),
                    Objects.requireNonNullElse(text(system, "status"), "pending"),
                    number(info, "cpu"), number(info, "mp"), number(info, "dp"),
                    info.get("u") instanceof Number uptime ? uptime.longValue() : null, load, agent, isOlder(agent, hubVersion));
        })
                // Machines that are down first, then by name.
                .sorted(Comparator.comparingInt((SystemInfo system) -> rank(system.status())).thenComparing(SystemInfo::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    static Overview toOverview(List<SystemInfo> systems, long triggered, String hubVersion) {
        List<SystemInfo> up = systems.stream().filter(system -> "up".equals(system.status())).toList();
        SystemInfo fullest = up.stream().filter(system -> system.memory() != null).max(Comparator.comparingDouble(SystemInfo::memory)).orElse(null);
        double cpu = up.stream().map(SystemInfo::cpu).filter(Objects::nonNull).mapToDouble(Double::doubleValue).average().orElse(0);
        return new Overview(systems.size(), up.size(), count(systems, "down"), count(systems, "paused"), count(systems, "pending"),
                Math.round(cpu * 10) / 10.0, fullest == null ? null : fullest.memory(), fullest == null ? null : fullest.name(),
                triggered, hubVersion);
    }

    /** The latest container sample of each machine, busiest by memory first. */
    @SuppressWarnings("unchecked")
    static List<Container> toContainers(List<Map<String, Object>> systems, List<Map<String, Object>> samples) {
        Map<String, String> names = new HashMap<>();
        for (Map<String, Object> system : systems) names.put(text(system, "id"), text(system, "name"));
        Set<String> seen = new HashSet<>();
        List<Container> containers = new ArrayList<>();
        for (Map<String, Object> sample : samples) {
            String system = text(sample, "system");
            if (!names.containsKey(system) || !seen.add(system)) continue;
            if (!(sample.get("stats") instanceof List<?> stats)) continue;
            for (Object entry : stats) {
                if (entry instanceof Map<?, ?> raw) {
                    Map<String, Object> container = (Map<String, Object>) raw;
                    containers.add(new Container(names.get(system), text(container, "n"),
                            ApiResponses.decimal(container, "c"), ApiResponses.decimal(container, "m")));
                }
            }
        }
        return containers.stream().sorted(Comparator.comparingDouble(Container::memoryMb).reversed()).limit(CONTAINERS).toList();
    }

    static List<Alert> toAlerts(List<Map<String, Object>> systems, List<Map<String, Object>> alerts) {
        Map<String, String> names = new HashMap<>();
        for (Map<String, Object> system : systems) names.put(text(system, "id"), text(system, "name"));
        return alerts.stream()
                .map(alert -> new Alert(names.getOrDefault(text(alert, "system"), text(alert, "system")), text(alert, "name"),
                        number(alert, "value"), (int) ApiResponses.whole(alert, "min"), Boolean.TRUE.equals(alert.get("triggered"))))
                // Firing alerts first.
                .sorted(Comparator.comparing((Alert alert) -> !alert.triggered()).thenComparing(Alert::system, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                .toList();
    }

    /** Whether an agent's version is older than the hub's, comparing numbers part by part. */
    static boolean isOlder(String agent, String hub) {
        if (agent == null || hub == null) return false;
        String[] a = agent.split("[.-]");
        String[] b = hub.split("[.-]");
        for (int i = 0; i < Math.min(a.length, b.length); i++) {
            int x = parseInt(a[i]);
            int y = parseInt(b[i]);
            if (x != y) return x < y;
        }
        return a.length < b.length;
    }

    private static int parseInt(String part) {
        try {
            return Integer.parseInt(part);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private static Double number(Map<String, Object> map, String key) {
        return map.get(key) instanceof Number number ? number.doubleValue() : null;
    }

    private static long count(List<SystemInfo> systems, String status) {
        return systems.stream().filter(system -> status.equals(system.status())).count();
    }

    private static int rank(String status) {
        int index = STATUS_ORDER.indexOf(status);
        return index < 0 ? STATUS_ORDER.size() : index;
    }
}
