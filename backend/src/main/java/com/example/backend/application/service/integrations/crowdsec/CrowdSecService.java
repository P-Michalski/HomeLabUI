package com.example.backend.application.service.integrations.crowdsec;

import com.example.backend.application.dto.integrations.crowdsec.CrowdSecDtos.Alert;
import com.example.backend.application.dto.integrations.crowdsec.CrowdSecDtos.Decision;
import com.example.backend.application.dto.integrations.crowdsec.CrowdSecDtos.Overview;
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

import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * CrowdSec: what its scenarios detected (alerts) and who is blocked because of it (decisions). Reads the Local API
 * as a machine (a watcher, added with "cscli machines add"), which signs in with its name and password and may also
 * delete decisions. The JWT is reused until the API refuses it.
 */
@Service
@RequiredArgsConstructor
public class CrowdSecService {
    private static final String SERVICE_NAME = "CrowdSec";
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };
    /** "ms" goes first, or "250ms" would be read as 250 minutes. */
    private static final Pattern GO_DURATION = Pattern.compile("(-?\\d+(?:\\.\\d+)?)(ms|h|m|s)");
    static final int ALERTS = 100;

    private final IntegrationHttpClientFactory httpClients;
    private final SessionCache sessions = new SessionCache();
    private Clock clock = Clock.systemUTC();

    void useClock(Clock clock) {
        this.clock = clock;
    }

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    private String logIn(Integration integration) {
        Map<String, Object> login = Map.of(
                "machine_id", String.valueOf(httpClients.getCredential(integration, "username")),
                "password", String.valueOf(httpClients.getCredential(integration, "password")),
                "scenarios", List.of());
        Map<String, Object> response;
        try {
            response = client(integration).post().uri("/v1/watchers/login").contentType(MediaType.APPLICATION_JSON)
                    .body(login).retrieve().body(OBJECT);
        } catch (HttpClientErrorException e) {
            throw new IntegrationCallException("CrowdSec rejected the machine name or password.", IntegrationCallException.Reason.AUTH);
        }
        if (response == null || text(response, "token") == null) {
            throw new IntegrationCallException("CrowdSec did not return a session.", IntegrationCallException.Reason.BAD_RESPONSE);
        }
        return text(response, "token");
    }

    private <T> T authorized(Integration integration, Function<String, T> request) {
        return ApiResponses.guarded(SERVICE_NAME, () -> sessions.call(integration, () -> logIn(integration), request));
    }

    private List<Map<String, Object>> alerts(Integration integration, String query) {
        List<Map<String, Object>> alerts = authorized(integration, token -> client(integration).get().uri("/v1/alerts?" + query)
                .header("Authorization", "Bearer " + token).retrieve().body(LIST));
        return alerts == null ? List.of() : alerts;
    }

    public void testConnection(Integration integration) {
        alerts(integration, "limit=1");
    }

    public Overview getOverview(Integration integration) {
        List<Alert> recent = toAlerts(alerts(integration, "limit=" + ALERTS));
        List<Decision> active = toDecisions(alerts(integration, "has_active_decision=true&limit=" + ALERTS));
        return toOverview(recent, active, clock.instant().getEpochSecond());
    }

    public List<Decision> getDecisions(Integration integration) {
        return toDecisions(alerts(integration, "has_active_decision=true&limit=" + ALERTS));
    }

    public List<Alert> getAlerts(Integration integration) {
        return toAlerts(alerts(integration, "limit=" + ALERTS));
    }

    /** Ends one active decision, for example a ban of an address that was blocked by mistake. */
    public void deleteDecision(Integration integration, long id) {
        boolean active = getDecisions(integration).stream().anyMatch(decision -> decision.id() == id);
        if (!active) throw new IllegalStateException("CrowdSec has no such active decision.");
        authorized(integration, token -> client(integration).delete().uri("/v1/decisions/{id}", id)
                .header("Authorization", "Bearer " + token).retrieve().toBodilessEntity());
    }

    static List<Alert> toAlerts(List<Map<String, Object>> alerts) {
        return alerts.stream().map(alert -> {
            Map<String, Object> source = child(alert, "source");
            String country = text(source, "cn");
            String network = firstOf(text(source, "as_name"), text(source, "range"));
            return new Alert(ApiResponses.whole(alert, "id"), firstOf(text(alert, "scenario"), text(alert, "message")),
                    firstOf(text(source, "value"), text(source, "ip")), text(source, "scope"),
                    country == null || country.isBlank() ? null : country, network == null || network.isBlank() ? null : network,
                    ApiResponses.whole(alert, "events_count"), children(alert, "decisions").size(), text(alert, "kind"),
                    epoch(firstOf(text(alert, "created_at"), text(alert, "start_at"))));
        })
                .sorted(Comparator.comparing(Alert::at, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /** The decisions inside alerts with an active one; a decision appears once even if two alerts carry it. */
    static List<Decision> toDecisions(List<Map<String, Object>> alerts) {
        Map<Long, Decision> decisions = new LinkedHashMap<>();
        for (Map<String, Object> alert : alerts) {
            for (Map<String, Object> decision : children(alert, "decisions")) {
                Long remaining = seconds(text(decision, "duration"));
                if (remaining != null && remaining <= 0) continue;
                long id = ApiResponses.whole(decision, "id");
                decisions.putIfAbsent(id, new Decision(id, text(decision, "value"), text(decision, "scope"), text(decision, "type"),
                        firstOf(text(decision, "scenario"), text(alert, "scenario")), text(decision, "origin"), remaining));
            }
        }
        return decisions.values().stream()
                .sorted(Comparator.comparing(Decision::expiresIn, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    static Overview toOverview(List<Alert> alerts, List<Decision> decisions, long now) {
        String top = alerts.stream().filter(alert -> !"cscli".equals(alert.origin()))
                .collect(Collectors.groupingBy(Alert::scenario, Collectors.counting()))
                .entrySet().stream().max(Map.Entry.comparingByValue()).map(Map.Entry::getKey).orElse(null);
        return new Overview(decisions.size(),
                decisions.stream().filter(decision -> "ban".equals(decision.type())).map(Decision::value).distinct().count(),
                alerts.stream().filter(alert -> alert.at() != null && alert.at() > now - 86_400).count(), alerts.size(), top,
                alerts.stream().map(Alert::at).filter(Objects::nonNull).max(Long::compare).orElse(null));
    }

    /** Go durations such as "167h59m59.5s" or "-3m2s" (an expired decision), in whole seconds. */
    static Long seconds(String duration) {
        if (duration == null || duration.isBlank()) return null;
        Matcher matcher = GO_DURATION.matcher(duration);
        double total = 0;
        boolean found = false;
        boolean negative = duration.trim().startsWith("-");
        while (matcher.find()) {
            found = true;
            double value = Math.abs(Double.parseDouble(matcher.group(1)));
            total += switch (matcher.group(2)) {
                case "h" -> value * 3600;
                case "m" -> value * 60;
                case "ms" -> value / 1000;
                default -> value;
            };
        }
        if (!found) return null;
        return (long) Math.floor(negative ? -total : total);
    }

    private static Long epoch(String date) {
        if (date == null) return null;
        try {
            return Instant.parse(date).getEpochSecond();
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static String firstOf(String... values) {
        for (String value : values) if (value != null && !value.isBlank()) return value;
        return null;
    }
}
