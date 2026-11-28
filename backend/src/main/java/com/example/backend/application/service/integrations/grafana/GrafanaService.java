package com.example.backend.application.service.integrations.grafana;

import com.example.backend.application.dto.integrations.grafana.GrafanaDtos.AlertRule;
import com.example.backend.application.dto.integrations.grafana.GrafanaDtos.Dashboard;
import com.example.backend.application.dto.integrations.grafana.GrafanaDtos.Datasource;
import com.example.backend.application.dto.integrations.grafana.GrafanaDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.*;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Grafana: alert rules and their state, datasources and whether they answer, and dashboards. A service account token
 * with the Viewer role is enough for everything. Datasource URLs and credentials are never passed on.
 */
@Service
@RequiredArgsConstructor
public class GrafanaService {
    private static final String SERVICE_NAME = "Grafana";
    private static final List<String> STATE_ORDER = List.of("firing", "error", "pending", "nodata", "inactive");

    private final IntegrationHttpClientFactory httpClients;

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    public void testConnection(Integration integration) {
        // /api/health answers without a token; the search needs one.
        ApiResponses.getList(SERVICE_NAME, client(integration), "/api/search?limit=1");
    }

    public Overview getOverview(Integration integration) {
        // The frontend settings carry Grafana's own update check; /api/health has the version alone.
        Map<String, Object> build = child(ApiResponses.getObject(SERVICE_NAME, client(integration), "/api/frontend/settings"), "buildInfo");
        String version = text(build, "version") != null ? text(build, "version")
                : text(ApiResponses.getObject(SERVICE_NAME, client(integration), "/api/health"), "version");
        List<AlertRule> rules = getAlerts(integration);
        List<Datasource> datasources = getDatasources(integration);
        long dashboards = ApiResponses.getList(SERVICE_NAME, client(integration), "/api/search?type=dash-db&limit=5000").size();
        return new Overview(version, text(build, "latestVersion"), flag(build, "hasUpdate"), dashboards, datasources.size(), datasources.stream().filter(source -> Boolean.FALSE.equals(source.healthy())).count(),
                rules.stream().filter(rule -> "firing".equals(rule.state())).count(), rules.stream().filter(rule -> "pending".equals(rule.state())).count());
    }

    /** Every alert rule managed by Grafana, firing and pending first. */
    public List<AlertRule> getAlerts(Integration integration) {
        Map<String, Object> answer = ApiResponses.getObject(SERVICE_NAME, client(integration), "/api/prometheus/grafana/api/v1/rules");
        return toAlerts(children(child(answer, "data"), "groups"));
    }

    static List<AlertRule> toAlerts(List<Map<String, Object>> groups) {
        return groups.stream().flatMap(group -> children(group, "rules").stream().map(rule -> {
                    Map<String, Object> labels = child(rule, "labels");
                    String state = Objects.toString(text(rule, "state"), "inactive").toLowerCase(Locale.ROOT);
                    if ("ok".equals(state) || "normal".equals(state)) state = "inactive";
                    if (rule.get("health") instanceof String health && !"ok".equals(health)) state = "error".equals(health) ? "error" : state;
                    return new AlertRule(text(rule, "name"), text(group, "file"), state, text(labels, "severity"),
                            text(child(rule, "annotations"), "summary"), ApiResponses.epochSeconds(activeAt(rule)));
                }))
                .sorted(Comparator.comparingInt((AlertRule rule) -> rank(rule.state())).thenComparing(AlertRule::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /** The rule's own activeAt; Grafana writes "0001-01-01T00:00:00Z" for rules that never fired. */
    private static String activeAt(Map<String, Object> rule) {
        String active = text(rule, "activeAt");
        return active == null || active.startsWith("0001-") ? null : active;
    }

    private static int rank(String state) {
        int index = STATE_ORDER.indexOf(state);
        return index < 0 ? STATE_ORDER.size() : index;
    }

    /** Every datasource with the result of its health check, failing ones first. */
    public List<Datasource> getDatasources(Integration integration) {
        RestClient client = client(integration);
        return ApiResponses.getList(SERVICE_NAME, client, "/api/datasources").stream().map(source -> {
                    Boolean healthy = null;
                    String message = null;
                    try {
                        Map<String, Object> health = ApiResponses.getObjectUnguarded(client, "/api/datasources/uid/{uid}/health", text(source, "uid"));
                        healthy = "OK".equalsIgnoreCase(text(health, "status"));
                        message = text(health, "message");
                    } catch (RestClientResponseException e) {
                        // 400 with a message when the datasource fails; 404 for types without a health check.
                        if (e.getStatusCode().value() != 404) {
                            healthy = false;
                            message = messageOf(e.getResponseBodyAsString());
                        }
                    }
                    return new Datasource(text(source, "name"), text(source, "typeName") != null ? text(source, "typeName") : text(source, "type"),
                            flag(source, "isDefault"), healthy, message);
                })
                .sorted(Comparator.comparing((Datasource source) -> !Boolean.FALSE.equals(source.healthy())).thenComparing(Datasource::name))
                .toList();
    }

    private static String messageOf(String body) {
        int start = body.indexOf("\"message\":\"");
        if (start < 0) return null;
        int end = body.indexOf('"', start + 11);
        return end < 0 ? null : body.substring(start + 11, end);
    }

    public List<Dashboard> getDashboards(Integration integration) {
        return ApiResponses.getList(SERVICE_NAME, client(integration), "/api/search?type=dash-db&limit=200").stream()
                .map(dashboard -> new Dashboard(text(dashboard, "title"), Objects.requireNonNullElse(text(dashboard, "folderTitle"), "General"),
                        text(dashboard, "url"), dashboard.get("tags") instanceof List<?> tags ? tags.stream().map(String::valueOf).toList() : List.of()))
                .sorted(Comparator.comparing(Dashboard::folder).thenComparing(Dashboard::title))
                .toList();
    }
}
