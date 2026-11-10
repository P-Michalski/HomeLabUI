package com.example.backend.application.service.integrations.portainer;

import com.example.backend.application.dto.integrations.portainer.PortainerDtos.Container;
import com.example.backend.application.dto.integrations.portainer.PortainerDtos.Environment;
import com.example.backend.application.dto.integrations.portainer.PortainerDtos.Overview;
import com.example.backend.application.dto.integrations.portainer.PortainerDtos.Stack;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class PortainerService {
    private static final String SERVICE_NAME = "Portainer";
    private static final long STATUS_UP = 1;
    private static final long STACK_ACTIVE = 1;
    /** Environment types that can be asked for containers directly: a local Docker socket and a Docker agent. */
    private static final Set<Long> DOCKER_TYPES = Set.of(1L, 2L);

    private static final Set<String> CONTAINER_ACTIONS = Set.of("start", "stop", "restart");
    private static final Pattern CONTAINER_ID = Pattern.compile("[0-9a-f]{12,64}");

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), "/api" + path);
    }

    private List<Map<String, Object>> list(Integration integration, String path, Object... variables) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), "/api" + path, variables);
    }

    /** The raw snapshot can be several megabytes per environment and none of it is used. */
    private List<Map<String, Object>> endpoints(Integration integration) {
        return list(integration, "/endpoints?excludeSnapshotRaw=true");
    }

    /** Numbers recorded every few minutes for the history widget. */
    public Map<String, Double> collectMetrics(Integration integration) {
        List<Environment> environments = toEnvironments(endpoints(integration));
        return Map.of("running", (double) environments.stream().mapToLong(Environment::running).sum(),
                "stopped", (double) environments.stream().mapToLong(Environment::stopped).sum());
    }

    public void testConnection(Integration integration) {
        endpoints(integration);
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/system/version"), toEnvironments(endpoints(integration)), list(integration, "/stacks").size());
    }

    public List<Environment> getEnvironments(Integration integration) {
        return toEnvironments(endpoints(integration));
    }

    public List<Stack> getStacks(Integration integration) {
        return toStacks(list(integration, "/stacks"), endpoints(integration));
    }

    public List<Container> getContainers(Integration integration) {
        List<Container> all = new ArrayList<>();
        for (Map<String, Object> endpoint : endpoints(integration)) {
            if (whole(endpoint, "Status") == STATUS_UP && DOCKER_TYPES.contains(whole(endpoint, "Type"))) {
                all.addAll(toContainers(text(endpoint, "Name"), whole(endpoint, "Id"), list(integration, "/endpoints/{id}/docker/containers/json?all=1", whole(endpoint, "Id"))));
            }
        }
        all.sort(Comparator.comparing((Container container) -> "running".equals(container.state())).thenComparing(Container::name));
        return all;
    }

    /** Starts, stops or restarts a container through Portainer's Docker proxy. */
    public void controlContainer(Integration integration, String action, long endpointId, String containerId) {
        if (!CONTAINER_ACTIONS.contains(action) || containerId == null || !CONTAINER_ID.matcher(containerId).matches()) {
            throw new IllegalStateException("That container action is not available.");
        }
        ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).build().post()
                .uri("/api/endpoints/{endpoint}/docker/containers/{id}/{action}", endpointId, containerId, action)
                .retrieve().toBodilessEntity());
    }

    private static Map<String, Object> snapshot(Map<String, Object> endpoint) {
        List<Map<String, Object>> snapshots = children(endpoint, "Snapshots");
        return snapshots.isEmpty() ? Map.of() : snapshots.get(0);
    }

    static Overview toOverview(Map<String, Object> version, List<Environment> environments, long stacks) {
        return new Overview(
                text(version, "ServerVersion"),
                flag(version, "UpdateAvailable"),
                environments.size(),
                environments.stream().filter(environment -> !environment.up()).count(),
                environments.stream().mapToLong(Environment::running).sum(),
                environments.stream().mapToLong(Environment::stopped).sum(),
                environments.stream().mapToLong(Environment::unhealthy).sum(),
                stacks,
                environments.stream().mapToLong(Environment::images).sum()
        );
    }

    static List<Environment> toEnvironments(List<Map<String, Object>> endpoints) {
        return endpoints.stream()
                .map(endpoint -> {
                    Map<String, Object> snapshot = snapshot(endpoint);
                    return new Environment(
                            text(endpoint, "Name"),
                            whole(endpoint, "Type"),
                            whole(endpoint, "Status") == STATUS_UP,
                            text(snapshot, "DockerVersion"),
                            whole(snapshot, "TotalCPU"),
                            whole(snapshot, "TotalMemory"),
                            whole(snapshot, "RunningContainerCount"),
                            whole(snapshot, "StoppedContainerCount"),
                            whole(snapshot, "UnhealthyContainerCount"),
                            whole(snapshot, "ImageCount"),
                            snapshot.get("Time") instanceof Number time ? time.longValue() : null
                    );
                })
                .sorted(Comparator.comparing(Environment::up).thenComparing(Environment::name))
                .toList();
    }

    static List<Stack> toStacks(List<Map<String, Object>> stacks, List<Map<String, Object>> endpoints) {
        Map<Long, String> names = endpoints.stream().collect(Collectors.toMap(endpoint -> whole(endpoint, "Id"), endpoint -> String.valueOf(text(endpoint, "Name"))));
        return stacks.stream()
                .map(stack -> new Stack(text(stack, "Name"), whole(stack, "Type"), whole(stack, "Status") == STACK_ACTIVE, names.get(whole(stack, "EndpointId"))))
                .sorted(Comparator.comparing(Stack::active).thenComparing(Stack::name))
                .toList();
    }

    static List<Container> toContainers(String environment, long endpointId, List<Map<String, Object>> containers) {
        return containers.stream()
                .map(container -> {
                    String health = text(child(container, "Health"), "Status");
                    return new Container(nameOf(container), environment, text(container, "Image"), text(container, "State"), text(container, "Status"), "none".equals(health) ? null : health,
                            endpointId, text(container, "Id"));
                })
                .toList();
    }

    /** Docker reports names with a leading slash. */
    private static String nameOf(Map<String, Object> container) {
        if (container.get("Names") instanceof List<?> names && !names.isEmpty()) {
            String name = String.valueOf(names.get(0));
            return name.startsWith("/") ? name.substring(1) : name;
        }
        return text(container, "Id");
    }
}
