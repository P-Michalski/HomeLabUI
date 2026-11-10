package com.example.backend.application.service.integrations.pulse;

import com.example.backend.application.dto.integrations.pulse.PulseDtos.Alert;
import com.example.backend.application.dto.integrations.pulse.PulseDtos.AttentionItem;
import com.example.backend.application.dto.integrations.pulse.PulseDtos.Overview;
import com.example.backend.application.dto.integrations.pulse.PulseDtos.Resource;
import com.example.backend.application.dto.integrations.pulse.PulseDtos.Storage;
import com.example.backend.application.dto.integrations.pulse.PulseDtos.UpdateStatus;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.stereotype.Service;

import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class PulseService {
    private static final String SERVICE_NAME = "Pulse";
    private static final int PAGE_SIZE = 100;
    private static final int MAX_PAGES = 5;
    private static final int HISTORY_ENTRIES = 30;
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        Map<String, Object> body = ApiResponses.guarded(SERVICE_NAME, () ->
                httpClients.getRestClientBuilder(integration).build().get().uri("/api" + path, variables).retrieve().body(OBJECT));
        return body == null ? Map.of() : body;
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        List<Map<String, Object>> body = ApiResponses.guarded(SERVICE_NAME, () ->
                httpClients.getRestClientBuilder(integration).build().get().uri("/api" + path).retrieve().body(LIST));
        return body == null ? List.of() : body;
    }

    public void testConnection(Integration integration) {
        object(integration, "/state/summary");
    }

    /** Pulse serves at most 100 resources at a time, so larger installations are read page by page. */
    private List<Map<String, Object>> resources(Integration integration, String type) {
        List<Map<String, Object>> all = new ArrayList<>();
        for (int page = 1; page <= MAX_PAGES; page++) {
            Map<String, Object> response = type == null
                    ? object(integration, "/resources?page={page}&limit={limit}", page, PAGE_SIZE)
                    : object(integration, "/resources?page={page}&limit={limit}&type={type}", page, PAGE_SIZE, type);
            all.addAll(children(response, "data"));
            if (page >= whole(child(response, "meta"), "totalPages")) {
                break;
            }
        }
        return all;
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/version"), object(integration, "/state/summary"));
    }

    public List<AttentionItem> getAttention(Integration integration) {
        return toAttention(object(integration, "/state/summary"));
    }

    public List<Resource> getResources(Integration integration) {
        return toResources(resources(integration, null));
    }

    public List<Storage> getStorage(Integration integration) {
        return toStorage(resources(integration, "storage"));
    }

    public List<Alert> getActiveAlerts(Integration integration) {
        return toAlerts(list(integration, "/alerts/active"));
    }

    public List<Alert> getAlertHistory(Integration integration) {
        return toAlerts(list(integration, "/alerts/history")).stream().limit(HISTORY_ENTRIES).toList();
    }

    public UpdateStatus getUpdates(Integration integration) {
        Map<String, Object> version = object(integration, "/version");
        return new UpdateStatus(text(version, "version"), flag(version, "updateAvailable"), text(version, "latestVersion"),
                whole(object(integration, "/infra-updates/summary"), "totalUpdates"));
    }

    static Overview toOverview(Map<String, Object> version, Map<String, Object> summary) {
        Map<String, Object> verdicts = child(summary, "verdicts");
        return new Overview(
                text(version, "version"),
                whole(summary, "activeAlerts"),
                whole(summary, "nodes"),
                whole(summary, "vms"),
                whole(summary, "containers"),
                whole(verdicts, "ok"),
                whole(verdicts, "attention"),
                whole(verdicts, "critical"),
                whole(verdicts, "stale")
        );
    }

    static List<AttentionItem> toAttention(Map<String, Object> summary) {
        return children(summary, "attention").stream()
                .map(item -> {
                    Map<String, Object> reason = child(item, "topReason");
                    return new AttentionItem(text(item, "name"), text(item, "type"), text(item, "verdict"),
                            reason.get("detail") != null ? text(reason, "detail") : text(reason, "code"));
                })
                .toList();
    }

    /** Resources with a problem come first, then the rest by name. */
    static List<Resource> toResources(List<Map<String, Object>> resources) {
        return resources.stream()
                .map(resource -> {
                    Map<String, Object> metrics = child(resource, "metrics");
                    return new Resource(
                            text(resource, "name"),
                            text(resource, "type"),
                            text(resource, "status"),
                            text(child(resource, "health"), "verdict"),
                            percent(metrics, "cpu"),
                            percent(metrics, "memory"),
                            percent(metrics, "disk"),
                            whole(resource, "uptime")
                    );
                })
                .sorted(Comparator.comparing((Resource resource) -> "ok".equals(resource.verdict())).thenComparing(Resource::name))
                .toList();
    }

    static List<Storage> toStorage(List<Map<String, Object>> resources) {
        return resources.stream()
                .map(resource -> {
                    Map<String, Object> disk = child(child(resource, "metrics"), "disk");
                    return new Storage(
                            text(resource, "name"),
                            text(resource, "status"),
                            disk.get("used") instanceof Number used ? used.longValue() : null,
                            disk.get("total") instanceof Number total ? total.longValue() : null,
                            percent(child(resource, "metrics"), "disk")
                    );
                })
                .sorted(Comparator.comparing(Storage::percent, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    static List<Alert> toAlerts(List<Map<String, Object>> alerts) {
        return alerts.stream()
                .map(alert -> new Alert(text(alert, "id"), text(alert, "level"), text(alert, "resourceName"), text(alert, "message"),
                        epochSeconds(text(alert, "startTime")), flag(alert, "acknowledged")))
                .sorted(Comparator.comparing(Alert::since, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    private static Double percent(Map<String, Object> metrics, String name) {
        return child(metrics, name).get("percent") instanceof Number value ? value.doubleValue() : null;
    }

    private static Long epochSeconds(String date) {
        try {
            return date == null ? null : OffsetDateTime.parse(date).toEpochSecond();
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
