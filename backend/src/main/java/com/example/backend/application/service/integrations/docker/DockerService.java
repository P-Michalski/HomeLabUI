package com.example.backend.application.service.integrations.docker;

import com.example.backend.application.dto.integrations.docker.DockerDtos.Container;
import com.example.backend.application.dto.integrations.docker.DockerDtos.Overview;
import com.example.backend.application.dto.integrations.docker.DockerDtos.Stack;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.map.Topology;
import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Kind;
import com.example.backend.application.service.map.Topology.Status;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

/**
 * The Docker Engine API of one host, without Portainer in between. Docker exposes it on TCP only with TLS and a client
 * certificate (port 2376), so the integration logs in with one (see ClientCertificates). Plain http on port 2375 works
 * too, but gives anyone on the network full control of the host, and the notes say so.
 */
@Service
@RequiredArgsConstructor
public class DockerService {
    private static final String SERVICE_NAME = "Docker";
    private static final Set<String> ACTIONS = Set.of("start", "stop", "restart");
    private static final Pattern CONTAINER_ID = Pattern.compile("[0-9a-f]{12,64}");
    private static final Pattern HEALTH = Pattern.compile("\\((healthy|unhealthy|health: starting)\\)");
    private static final String COMPOSE_PROJECT = "com.docker.compose.project";
    private static final String COMPOSE_SERVICE = "com.docker.compose.service";

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), path);
    }

    private List<Map<String, Object>> rawContainers(Integration integration) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), "/containers/json?all=1");
    }

    public void testConnection(Integration integration) {
        object(integration, "/version");
    }

    public Overview getOverview(Integration integration) {
        Map<String, Object> info = object(integration, "/info");
        Map<String, Object> version = object(integration, "/version");
        long unhealthy = toContainers(rawContainers(integration)).stream().filter(container -> "unhealthy".equals(container.health())).count();
        return new Overview(text(info, "Name"), text(version, "Version"), text(version, "ApiVersion"), text(info, "OperatingSystem"),
                whole(info, "NCPU"), whole(info, "MemTotal"), whole(info, "Containers"), whole(info, "ContainersRunning"),
                whole(info, "ContainersPaused"), whole(info, "ContainersStopped"), unhealthy, whole(info, "Images"));
    }

    public List<Container> getContainers(Integration integration) {
        return toContainers(rawContainers(integration));
    }

    public List<Stack> getStacks(Integration integration) {
        return toStacks(getContainers(integration));
    }

    /** Starts, stops or restarts a container. The action and the ID are checked before they reach the URL. */
    public void control(Integration integration, String action, String id) {
        if (!ACTIONS.contains(action)) {
            throw new IllegalStateException("Unsupported action: " + action);
        }
        if (id == null || !CONTAINER_ID.matcher(id).matches()) {
            throw new IllegalStateException("That is not a Docker container ID.");
        }
        ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).build().post()
                .uri("/containers/{id}/{action}", id, action).retrieve().toBodilessEntity());
    }

    /** The host and its containers for the homelab map; the host is where the integration's address points. */
    public Topology getTopology(Integration integration) {
        Map<String, Object> info = object(integration, "/info");
        return toTopology(hostOf(integration.getUrl()), text(info, "Name"), text(info, "ServerVersion"), getContainers(integration));
    }

    static Topology toTopology(String host, String name, String version, List<Container> containers) {
        List<Item> items = new ArrayList<>();
        items.add(Item.builder().key("host").kind(Kind.DOCKER_HOST).label(name).status(Status.OK)
                .ips(host == null ? List.of() : List.of(host))
                .facts(Topology.facts("dockerVersion", version, "running", containers.stream().filter(c -> "running".equals(c.state())).count(),
                        "stopped", containers.stream().filter(c -> !"running".equals(c.state())).count()))
                .build());
        for (Container container : containers) {
            items.add(Item.builder().key("ctr/" + container.id()).kind(Kind.CONTAINER).label(container.name()).status(status(container))
                    .parent("host").ports(container.ports()).hint(container.image())
                    .facts(Topology.facts("image", container.image(), "state", container.state(), "status", container.status()))
                    .build());
        }
        return new Topology(items);
    }

    private static Status status(Container container) {
        return switch (Objects.toString(container.state(), "")) {
            case "running" -> "unhealthy".equals(container.health()) ? Status.WARNING : Status.OK;
            case "exited", "created" -> Status.OFF;
            case "paused", "restarting" -> Status.WARNING;
            default -> Status.ERROR;
        };
    }

    static List<Container> toContainers(List<Map<String, Object>> containers) {
        return containers.stream().map(container -> {
                    String status = text(container, "Status");
                    var health = status == null ? null : HEALTH.matcher(status);
                    String healthState = health != null && health.find() ? health.group(1).replace("health: ", "") : null;
                    Map<String, Object> labels = child(container, "Labels");
                    return new Container(text(container, "Id"), name(container), text(container, "Image"), text(container, "State"), status,
                            healthState, text(labels, COMPOSE_PROJECT),
                            children(container, "Ports").stream().filter(port -> port.get("PublicPort") instanceof Number)
                                    .map(port -> (int) whole(port, "PublicPort")).distinct().sorted().toList(),
                            container.get("Created") instanceof Number created ? created.longValue() : null);
                })
                // Problems first (not running or unhealthy), then by name.
                .sorted(Comparator.comparing((Container container) -> "running".equals(container.state()) && !"unhealthy".equals(container.health()))
                        .thenComparing(Container::name))
                .toList();
    }

    /** Containers grouped by Compose project; containers outside any project are left out. */
    static List<Stack> toStacks(List<Container> containers) {
        Map<String, List<Container>> projects = containers.stream().filter(container -> container.project() != null)
                .collect(Collectors.groupingBy(Container::project, TreeMap::new, Collectors.toList()));
        return projects.entrySet().stream().map(project -> new Stack(project.getKey(),
                        project.getValue().stream().filter(container -> "running".equals(container.state())).count(), project.getValue().size(),
                        project.getValue().stream().map(Container::name).sorted().toList()))
                .sorted(Comparator.comparing((Stack stack) -> stack.running() == stack.total()).thenComparing(Stack::name))
                .toList();
    }

    /** Docker reports names with a leading slash. */
    private static String name(Map<String, Object> container) {
        if (container.get("Names") instanceof List<?> names && !names.isEmpty()) {
            String name = String.valueOf(names.get(0));
            return name.startsWith("/") ? name.substring(1) : name;
        }
        String id = text(container, "Id");
        return id == null ? "?" : id.substring(0, Math.min(12, id.length()));
    }

    private static String hostOf(String url) {
        try {
            return url == null ? null : URI.create(url.trim()).getHost();
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
