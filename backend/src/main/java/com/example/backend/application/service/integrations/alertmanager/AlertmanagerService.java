package com.example.backend.application.service.integrations.alertmanager;

import com.example.backend.application.dto.integrations.alertmanager.AlertmanagerDtos.Alert;
import com.example.backend.application.dto.integrations.alertmanager.AlertmanagerDtos.Overview;
import com.example.backend.application.dto.integrations.alertmanager.AlertmanagerDtos.Silence;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

@Service
@RequiredArgsConstructor
public class AlertmanagerService {
    private static final String SERVICE_NAME = "Alertmanager";
    private static final String API = "/api/v2";

    private static final Duration SILENCE_LENGTH = Duration.ofHours(1);
    private static final String SILENCE_AUTHOR = "HomeLabUI";

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path);
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path);
    }

    public void testConnection(Integration integration) {
        object(integration, "/status");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/status"), getAlerts(integration), getSilences(integration), list(integration, "/receivers").size());
    }

    public List<Alert> getAlerts(Integration integration) {
        return toAlerts(list(integration, "/alerts"));
    }

    public List<Silence> getSilences(Integration integration) {
        return toSilences(list(integration, "/silences"));
    }

    /** Silences one alert for an hour, matching all of its labels exactly. */
    public void silence(Integration integration, Map<String, String> labels) {
        if (labels == null || labels.isEmpty()) {
            throw new IllegalStateException("The alert has no labels to silence.");
        }
        Instant now = Instant.now();
        Map<String, Object> silence = Map.of(
                "matchers", labels.entrySet().stream().map(label -> Map.of("name", label.getKey(), "value", label.getValue(), "isRegex", false, "isEqual", true)).toList(),
                "startsAt", now.toString(),
                "endsAt", now.plus(SILENCE_LENGTH).toString(),
                "createdBy", SILENCE_AUTHOR,
                "comment", "Silenced for an hour from HomeLabUI");
        ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).build().post().uri(API + "/silences")
                .contentType(MediaType.APPLICATION_JSON).body(silence).retrieve().toBodilessEntity());
    }

    /** Ends a silence early, so its alerts notify again. */
    public void expire(Integration integration, String silenceId) {
        if (silenceId == null || !silenceId.matches("[0-9a-fA-F-]{8,64}")) {
            throw new IllegalStateException("That is not a silence ID.");
        }
        ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).build().delete().uri(API + "/silence/{id}", silenceId)
                .retrieve().toBodilessEntity());
    }

    static Overview toOverview(Map<String, Object> status, List<Alert> alerts, List<Silence> silences, long receivers) {
        return new Overview(
                text(child(status, "versionInfo"), "version"),
                alerts.stream().filter(alert -> "active".equals(alert.state())).count(),
                alerts.stream().filter(alert -> "suppressed".equals(alert.state())).count(),
                silences.stream().filter(silence -> "active".equals(silence.state())).count(),
                receivers,
                text(child(status, "cluster"), "status")
        );
    }

    /** Critical alerts come first, then the ones that started most recently. */
    static List<Alert> toAlerts(List<Map<String, Object>> alerts) {
        return alerts.stream()
                .map(alert -> {
                    Map<String, Object> labels = child(alert, "labels");
                    Map<String, Object> annotations = child(alert, "annotations");
                    return new Alert(text(labels, "alertname"), text(labels, "severity"), text(child(alert, "status"), "state"), text(labels, "instance"),
                            annotations.get("summary") != null ? text(annotations, "summary") : text(annotations, "description"), epochSeconds(text(alert, "startsAt")),
                            labels.entrySet().stream().collect(Collectors.toMap(Map.Entry::getKey, entry -> String.valueOf(entry.getValue()))));
                })
                .sorted(Comparator.comparing((Alert alert) -> !"critical".equals(alert.severity()))
                        .thenComparing(Alert::since, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /** Silences that have ended stay in Alertmanager for a while, but are no longer of interest. */
    static List<Silence> toSilences(List<Map<String, Object>> silences) {
        return silences.stream()
                .map(silence -> new Silence(text(silence, "comment"), text(silence, "createdBy"), matchers(children(silence, "matchers")), text(child(silence, "status"), "state"), epochSeconds(text(silence, "endsAt")), text(silence, "id")))
                .filter(silence -> !"expired".equals(silence.state()))
                .sorted(Comparator.comparing(Silence::ends, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    private static String matchers(List<Map<String, Object>> matchers) {
        return matchers.stream()
                .map(matcher -> {
                    boolean equal = !matcher.containsKey("isEqual") || flag(matcher, "isEqual");
                    String operator = flag(matcher, "isRegex") ? (equal ? "=~" : "!~") : (equal ? "=" : "!=");
                    return text(matcher, "name") + operator + text(matcher, "value");
                })
                .collect(Collectors.joining(", "));
    }
}
