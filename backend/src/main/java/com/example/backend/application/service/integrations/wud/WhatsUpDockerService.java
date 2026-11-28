package com.example.backend.application.service.integrations.wud;

import com.example.backend.application.dto.integrations.wud.WhatsUpDockerDtos.Container;
import com.example.backend.application.dto.integrations.wud.WhatsUpDockerDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

@Service
@RequiredArgsConstructor
public class WhatsUpDockerService {
    private static final String SERVICE_NAME = "What's Up Docker";
    private static final String API = "/api";
    /** Triggers that replace a container with its new image; notification triggers (mail, ntfy, ...) do not update anything. */
    private static final Set<String> UPDATING_TRIGGERS = Set.of("docker", "dockercompose");
    private static final Pattern CONTAINER_ID = Pattern.compile("[0-9a-f]{12,64}");
    /** Pulling a large image and recreating the container can take minutes. */
    private static final Duration UPDATE_TIMEOUT = Duration.ofMinutes(15);

    private final IntegrationHttpClientFactory httpClients;

    private List<Map<String, Object>> list(Integration integration, String path) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path);
    }

    /** The application endpoint answers without a login, so the test reads something that needs one. */
    public void testConnection(Integration integration) {
        list(integration, "/watchers");
    }

    public Overview getOverview(Integration integration) {
        String version = text(ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + "/app"), "version");
        return toOverview(version, getContainers(integration), list(integration, "/watchers").size(), list(integration, "/triggers").size());
    }

    public List<Container> getContainers(Integration integration) {
        return toContainers(list(integration, "/containers"), list(integration, "/triggers"));
    }

    /**
     * Updates one container by running WUD's docker (or docker-compose) trigger for it, as the "update" button in WUD
     * does. The container and the trigger are checked against what WUD reports right now.
     */
    public void update(Integration integration, String containerId, String trigger) {
        if (containerId == null || !CONTAINER_ID.matcher(containerId).matches()) {
            throw new IllegalStateException("That is not a container ID.");
        }
        Container container = getContainers(integration).stream().filter(candidate -> containerId.equals(candidate.id())).findFirst()
                .orElseThrow(() -> new IllegalStateException("What's Up Docker does not watch that container any more."));
        if (container.updateTrigger() == null || !container.updateTrigger().equals(trigger)) {
            throw new IllegalStateException("What's Up Docker has no docker trigger for " + container.name() + ".");
        }
        String[] parts = trigger.split("\\.", 2);
        ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getSlowRestClientBuilder(integration, UPDATE_TIMEOUT).build().post()
                .uri(API + "/containers/{id}/triggers/{type}/{name}", containerId, parts[0], parts[1]).retrieve().toBodilessEntity());
    }

    /**
     * The first docker or docker-compose trigger the container may use: WUD's include and exclude lists (comma
     * separated trigger IDs, optionally with ":major" or similar) narrow down the configured triggers.
     */
    static String updateTrigger(Map<String, Object> container, List<Map<String, Object>> triggers) {
        List<String> include = ids(text(container, "triggerInclude"));
        List<String> exclude = ids(text(container, "triggerExclude"));
        return triggers.stream()
                .filter(trigger -> UPDATING_TRIGGERS.contains(text(trigger, "type")))
                .map(trigger -> text(trigger, "id") != null ? text(trigger, "id") : text(trigger, "type") + "." + text(trigger, "name"))
                .filter(id -> (include.isEmpty() || include.contains(id)) && !exclude.contains(id))
                .findFirst().orElse(null);
    }

    private static List<String> ids(String list) {
        if (list == null || list.isBlank()) return List.of();
        return Arrays.stream(list.split(",")).map(String::trim).map(id -> id.split(":")[0].toLowerCase()).filter(id -> !id.isEmpty()).toList();
    }

    static Overview toOverview(String version, List<Container> containers, long watchers, long triggers) {
        return new Overview(
                version,
                containers.size(),
                containers.stream().filter(container -> "running".equals(container.status())).count(),
                containers.stream().filter(Container::updateAvailable).count(),
                watchers,
                triggers
        );
    }

    static List<Container> toContainers(List<Map<String, Object>> containers) {
        return toContainers(containers, List.of());
    }

    /** Containers with an update come first. */
    static List<Container> toContainers(List<Map<String, Object>> containers, List<Map<String, Object>> triggers) {
        return containers.stream()
                .map(container -> {
                    Map<String, Object> image = child(container, "image");
                    Map<String, Object> update = child(container, "updateKind");
                    return new Container(
                            text(container, "displayName") != null ? text(container, "displayName") : text(container, "name"),
                            text(image, "name"),
                            text(container, "status"),
                            text(child(image, "tag"), "value"),
                            flag(container, "updateAvailable"),
                            text(update, "kind"),
                            text(update, "remoteValue"),
                            text(update, "semverDiff"),
                            text(container, "stack"),
                            text(child(container, "error"), "message"),
                            text(container, "id"),
                            updateTrigger(container, triggers)
                    );
                })
                .sorted(Comparator.comparing((Container container) -> !container.updateAvailable()).thenComparing(Container::name))
                .toList();
    }
}
