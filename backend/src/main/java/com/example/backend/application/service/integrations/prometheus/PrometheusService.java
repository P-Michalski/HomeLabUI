package com.example.backend.application.service.integrations.prometheus;

import com.example.backend.application.dto.integrations.prometheus.PrometheusDtos.Alert;
import com.example.backend.application.dto.integrations.prometheus.PrometheusDtos.Metric;
import com.example.backend.application.dto.integrations.prometheus.PrometheusDtos.Overview;
import com.example.backend.application.dto.integrations.prometheus.PrometheusDtos.Rule;
import com.example.backend.application.dto.integrations.prometheus.PrometheusDtos.Target;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class PrometheusService {
    private static final String SERVICE_NAME = "Prometheus";

    private final IntegrationHttpClientFactory httpClients;

    /** Every Prometheus response wraps its content in a "data" field. */
    private Map<String, Object> data(Integration integration, String path) {
        return child(ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), "/api/v1" + path), "data");
    }

    public void testConnection(Integration integration) {
        data(integration, "/status/buildinfo");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(data(integration, "/status/buildinfo"), data(integration, "/status/runtimeinfo"), data(integration, "/status/tsdb"),
                toTargets(activeTargets(integration)), toAlerts(alerts(integration)));
    }

    public List<Target> getTargets(Integration integration) {
        return toTargets(activeTargets(integration));
    }

    public List<Alert> getAlerts(Integration integration) {
        return toAlerts(alerts(integration));
    }

    public List<Rule> getRules(Integration integration) {
        return toRules(children(data(integration, "/rules"), "groups"));
    }

    public List<Metric> getTopMetrics(Integration integration) {
        return children(data(integration, "/status/tsdb"), "seriesCountByMetricName").stream()
                .map(metric -> new Metric(text(metric, "name"), whole(metric, "value")))
                .toList();
    }

    private List<Map<String, Object>> activeTargets(Integration integration) {
        return children(data(integration, "/targets?state=active"), "activeTargets");
    }

    private List<Map<String, Object>> alerts(Integration integration) {
        return children(data(integration, "/alerts"), "alerts");
    }

    static Overview toOverview(Map<String, Object> build, Map<String, Object> runtime, Map<String, Object> tsdb, List<Target> targets, List<Alert> alerts) {
        return new Overview(
                text(build, "version"),
                targets.stream().filter(target -> "up".equals(target.health())).count(),
                targets.size(),
                alerts.stream().filter(alert -> "firing".equals(alert.state())).count(),
                alerts.stream().filter(alert -> "pending".equals(alert.state())).count(),
                whole(child(tsdb, "headStats"), "numSeries"),
                text(runtime, "storageRetention"),
                flag(runtime, "reloadConfigSuccess")
        );
    }

    /** Targets that are down come first. */
    static List<Target> toTargets(List<Map<String, Object>> targets) {
        return targets.stream()
                .map(target -> {
                    Map<String, Object> labels = child(target, "labels");
                    String error = text(target, "lastError");
                    return new Target(text(labels, "job"), text(labels, "instance"), text(target, "health"),
                            error == null || error.isEmpty() ? null : error, decimal(target, "lastScrapeDuration"), epochSeconds(text(target, "lastScrape")));
                })
                .sorted(Comparator.comparing((Target target) -> "up".equals(target.health())).thenComparing(Target::job).thenComparing(Target::instance))
                .toList();
    }

    /** Firing alerts come first, then the ones that started most recently. */
    static List<Alert> toAlerts(List<Map<String, Object>> alerts) {
        return alerts.stream()
                .map(alert -> {
                    Map<String, Object> labels = child(alert, "labels");
                    Map<String, Object> annotations = child(alert, "annotations");
                    String summary = annotations.get("summary") != null ? text(annotations, "summary") : text(annotations, "description");
                    return new Alert(text(labels, "alertname"), text(alert, "state"), text(labels, "severity"), summary, epochSeconds(text(alert, "activeAt")));
                })
                .sorted(Comparator.comparing((Alert alert) -> !"firing".equals(alert.state()))
                        .thenComparing(Alert::activeSince, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /** Rules that fail to evaluate come first. */
    static List<Rule> toRules(List<Map<String, Object>> groups) {
        return groups.stream()
                .flatMap(group -> children(group, "rules").stream().map(rule -> new Rule(
                        text(rule, "name"), text(group, "name"), text(rule, "type"), text(rule, "state"), text(rule, "health"), text(rule, "lastError"))))
                .sorted(Comparator.comparing((Rule rule) -> "ok".equals(rule.health())).thenComparing(Rule::group).thenComparing(Rule::name))
                .toList();
    }
}
