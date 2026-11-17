package com.example.backend.application.service.integrations.homeassistant;

import com.example.backend.application.dto.integrations.homeassistant.HomeAssistantDtos.Activity;
import com.example.backend.application.dto.integrations.homeassistant.HomeAssistantDtos.Automation;
import com.example.backend.application.dto.integrations.homeassistant.HomeAssistantDtos.Overview;
import com.example.backend.application.dto.integrations.homeassistant.HomeAssistantDtos.Unavailable;
import com.example.backend.application.dto.integrations.homeassistant.HomeAssistantDtos.Update;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Pattern;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

@Service
@RequiredArgsConstructor
public class HomeAssistantService {
    private static final String SERVICE_NAME = "Home Assistant";
    private static final Duration ACTIVITY_PERIOD = Duration.ofHours(24);
    private static final int ACTIVITY_LIMIT = 100;
    /** Entity IDs are a domain and an object ID, both lowercase letters, digits and underscores. */
    private static final Pattern AUTOMATION_ID = Pattern.compile("automation\\.[a-z0-9_]+");

    private final IntegrationHttpClientFactory httpClients;
    private final Clock clock = Clock.systemUTC();

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), path, variables);
    }

    private List<Map<String, Object>> list(Integration integration, String path, Object... variables) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), path, variables);
    }

    private List<Map<String, Object>> states(Integration integration) {
        return list(integration, "/api/states");
    }

    /** The root answers only with a valid token, so it checks the token as well as the address. */
    public void testConnection(Integration integration) {
        object(integration, "/api/");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/api/config"), states(integration));
    }

    public List<Unavailable> getUnavailable(Integration integration) {
        return toUnavailable(states(integration));
    }

    public List<Update> getUpdates(Integration integration) {
        return toUpdates(states(integration));
    }

    public List<Automation> getAutomations(Integration integration) {
        return toAutomations(states(integration));
    }

    public List<Activity> getActivity(Integration integration) {
        String start = OffsetDateTime.now(clock).minus(ACTIVITY_PERIOD).withNano(0).format(DateTimeFormatter.ISO_OFFSET_DATE_TIME);
        return toActivity(list(integration, "/api/logbook/{start}", start));
    }

    /** Runs automation.turn_on, automation.turn_off or automation.trigger for one automation. */
    public void callAutomationService(Integration integration, String service, String entityId) {
        if (entityId == null || !AUTOMATION_ID.matcher(entityId).matches()) {
            throw new IllegalStateException("Not an automation: " + entityId);
        }
        ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).build().post()
                .uri("/api/services/automation/{service}", service)
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("entity_id", entityId)).retrieve().toBodilessEntity());
    }

    /** Installs the newest version for one update entity (Home Assistant Core, an add-on, the OS, a device's firmware). */
    public void installUpdate(Integration integration, String entityId) {
        if (entityId == null || !entityId.matches("update\\.[a-z0-9_]+")) {
            throw new IllegalStateException("Not an update entity: " + entityId);
        }
        ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).build().post()
                .uri("/api/services/update/install")
                .contentType(MediaType.APPLICATION_JSON).body(Map.of("entity_id", entityId)).retrieve().toBodilessEntity());
    }

    static String domain(String entityId) {
        int dot = entityId == null ? -1 : entityId.indexOf('.');
        return dot < 0 ? "" : entityId.substring(0, dot);
    }

    private static String name(Map<String, Object> state) {
        String friendly = text(child(state, "attributes"), "friendly_name");
        return friendly == null ? text(state, "entity_id") : friendly;
    }

    private static boolean inDomain(Map<String, Object> state, String domain) {
        return domain.equals(domain(text(state, "entity_id")));
    }

    static Overview toOverview(Map<String, Object> config, List<Map<String, Object>> states) {
        List<Map<String, Object>> automations = states.stream().filter(state -> inDomain(state, "automation")).toList();
        return new Overview(
                text(config, "version"),
                text(config, "location_name"),
                text(config, "state"),
                states.size(),
                automations.size(),
                automations.stream().filter(state -> "on".equals(text(state, "state"))).count(),
                states.stream().filter(state -> "unavailable".equals(text(state, "state"))).count(),
                states.stream().filter(state -> inDomain(state, "update") && "on".equals(text(state, "state"))).count()
        );
    }

    /**
     * Only "unavailable" counts as a problem. "unknown" is the normal state of buttons, scenes and many sensors
     * until they first report, so listing it would bury the real problems.
     */
    static List<Unavailable> toUnavailable(List<Map<String, Object>> states) {
        return states.stream()
                .filter(state -> "unavailable".equals(text(state, "state")))
                .map(state -> new Unavailable(text(state, "entity_id"), name(state), domain(text(state, "entity_id")), epochSeconds(text(state, "last_changed"))))
                .sorted(Comparator.comparing(Unavailable::since, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    /** An update entity is "on" while a newer version is available. */
    static List<Update> toUpdates(List<Map<String, Object>> states) {
        return states.stream()
                .filter(state -> inDomain(state, "update") && "on".equals(text(state, "state")))
                .map(state -> {
                    Map<String, Object> attributes = child(state, "attributes");
                    String title = text(attributes, "title");
                    return new Update(text(state, "entity_id"), title == null ? name(state) : title, text(attributes, "installed_version"),
                            text(attributes, "latest_version"), Boolean.TRUE.equals(attributes.get("in_progress")));
                })
                .sorted(Comparator.comparing(Update::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    static List<Automation> toAutomations(List<Map<String, Object>> states) {
        return states.stream()
                .filter(state -> inDomain(state, "automation"))
                .map(state -> new Automation(text(state, "entity_id"), name(state), "on".equals(text(state, "state")),
                        epochSeconds(text(child(state, "attributes"), "last_triggered"))))
                .sorted(Comparator.comparing(Automation::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    /** Newest first. Entries without a message describe a state change, so the new state is shown instead. */
    static List<Activity> toActivity(List<Map<String, Object>> entries) {
        return entries.stream()
                .map(entry -> {
                    String message = text(entry, "message");
                    String state = text(entry, "state");
                    return new Activity(text(entry, "name"), message != null ? message : state == null ? null : "changed to " + state,
                            text(entry, "entity_id"), epochSeconds(text(entry, "when")));
                })
                .filter(activity -> activity.when() != null)
                .sorted(Comparator.comparing(Activity::when, Comparator.reverseOrder()))
                .limit(ACTIVITY_LIMIT)
                .toList();
    }
}
