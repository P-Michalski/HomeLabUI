package com.example.backend.application.service.map;

import com.example.backend.application.dto.map.HomelabMapDtos.MapGraph;
import com.example.backend.application.dto.map.HomelabMapDtos.MapIntegration;
import com.example.backend.application.dto.map.HomelabMapDtos.MapLink;
import com.example.backend.application.dto.map.HomelabMapDtos.MapNode;
import com.example.backend.application.dto.map.HomelabMapDtos.MapProblem;
import com.example.backend.application.dto.map.HomelabMapDtos.MapSource;
import com.example.backend.application.dto.problems.ProblemDtos.ProblemResponse;
import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Kind;
import com.example.backend.application.service.map.Topology.Status;
import com.example.backend.domain.integrations.integration.IntegrationType;

import java.net.URI;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;

/**
 * Joins what each integration sees into one map. Pure: it gets the data and returns the graph, so it is tested
 * without any service.
 * <p>
 * The same machine is often seen by several integrations: Proxmox knows a container, Portainer knows the Docker
 * host inside it, UpSnap can wake it, UniFi sees it on the network. They are recognised as one by IP or MAC
 * address, in the order of {@link #PRIORITY}, so the integration that knows most about a machine names it. Two
 * integrations of the same cluster (for example one per server) give one cluster with each machine once.
 * Each integration is then placed as a service on the machine its address points to, and inside the container
 * that publishes its port when there is one. Open problems colour the node they are about.
 */
public final class HomelabMapAssembler {
    /** What one integration gave: its topology, or the reason it could not be read. */
    public record Source(UUID integrationId, String name, IntegrationType type, String url, Topology topology, String error) {
    }

    /** Integrations that describe machines in the most detail come first and name the machines. */
    static final List<IntegrationType> PRIORITY = List.of(IntegrationType.PROXMOX, IntegrationType.UNIFI, IntegrationType.PORTAINER, IntegrationType.UPSNAP);
    /** Kinds that are machines with their own address, which other integrations can point at. */
    private static final Set<Kind> MACHINES = EnumSet.of(Kind.SERVER, Kind.VM, Kind.LXC, Kind.DOCKER_HOST, Kind.DEVICE, Kind.NETWORK_DEVICE, Kind.HOST);
    /** Kinds that add to any machine another integration already describes, when the address matches. Others join only the same kind. */
    private static final Set<Kind> JOINABLE = EnumSet.of(Kind.DOCKER_HOST, Kind.DEVICE);
    private static final String UNREACHABLE = "UNREACHABLE";

    private static final class Node {
        final String id;
        final Kind kind;
        final String label;
        Status status;
        String parent;
        final List<MapIntegration> integrations = new ArrayList<>();
        final Set<String> ips = new LinkedHashSet<>();
        final Set<String> macs = new LinkedHashSet<>();
        final Set<Integer> ports = new LinkedHashSet<>();
        final String hint;
        final Map<String, Object> facts = new LinkedHashMap<>();
        final List<MapProblem> problems = new ArrayList<>();
        String url;

        Node(String id, Kind kind, String label, Status status, String hint) {
            this.id = id;
            this.kind = kind;
            this.label = label;
            this.status = status;
            this.hint = hint;
        }

        MapNode toDto() {
            return new MapNode(id, kind.name(), label, status.name(), parent, List.copyOf(integrations), List.copyOf(ips),
                    Map.copyOf(facts), List.copyOf(problems), url);
        }
    }

    private final Function<String, String> resolve;
    private final Map<String, Node> nodes = new LinkedHashMap<>();
    private final Map<String, String> byIp = new HashMap<>();
    private final Map<String, String> byMac = new HashMap<>();
    /** Clusters by integration type and name, since a cluster has no address of its own. */
    private final Map<String, String> clusters = new HashMap<>();
    /** Integration and item key to the node the item became, or was joined into. */
    private final Map<String, String> placed = new HashMap<>();
    /** The nodes each integration created itself, where its problems are looked for. */
    private final Map<UUID, List<String>> created = new HashMap<>();
    private final List<MapLink> links = new ArrayList<>();

    private HomelabMapAssembler(Function<String, String> resolve) {
        this.resolve = resolve;
    }

    /**
     * @param resolve turns a host name into an IP address (or returns it unchanged when it cannot)
     */
    public static MapGraph assemble(List<Source> sources, List<ProblemResponse> problems, Function<String, String> resolve, Instant now) {
        HomelabMapAssembler map = new HomelabMapAssembler(resolve);
        List<Source> ordered = new ArrayList<>(sources);
        ordered.sort(Comparator.comparingInt((Source source) -> priority(source.type())).thenComparing(Source::name, String.CASE_INSENSITIVE_ORDER));
        List<MapSource> states = new ArrayList<>();
        for (Source source : ordered) {
            if (source.topology() != null) map.addTopology(source);
        }
        for (Source source : ordered) {
            map.addService(source);
            states.add(new MapSource(source.integrationId(), source.name(), source.type().name(),
                    source.error() != null ? "FAILED" : source.topology() != null ? "MAPPED" : "SERVICE", source.error()));
        }
        map.addProblems(problems);
        return new MapGraph(now, map.nodes.values().stream().map(Node::toDto).toList(), List.copyOf(map.links), states);
    }

    private static int priority(IntegrationType type) {
        int index = PRIORITY.indexOf(type);
        return index < 0 ? PRIORITY.size() : index;
    }

    private static String shortId(UUID id) {
        return id.toString().substring(0, 8);
    }

    private static String placedKey(UUID integrationId, String key) {
        return integrationId + "|" + key;
    }

    private static MapIntegration reference(Source source) {
        return new MapIntegration(source.integrationId(), source.name(), source.type().name());
    }

    private List<String> addresses(List<String> ips) {
        return ips.stream().map(ip -> Objects.requireNonNullElse(resolve.apply(ip), ip).toLowerCase()).distinct().toList();
    }

    private String machineWith(List<String> ips, List<String> macs) {
        for (String mac : macs) {
            if (byMac.containsKey(mac)) return byMac.get(mac);
        }
        for (String ip : ips) {
            if (byIp.containsKey(ip)) return byIp.get(ip);
        }
        return null;
    }

    private void index(Node node) {
        if (!MACHINES.contains(node.kind)) return;
        node.ips.forEach(ip -> byIp.putIfAbsent(ip, node.id));
        node.macs.forEach(mac -> byMac.putIfAbsent(mac, node.id));
    }

    private void addTopology(Source source) {
        UUID integration = source.integrationId();
        List<Item> clients = new ArrayList<>();
        for (Item item : source.topology().items()) {
            if (item.kind() == Kind.CLIENT) {
                clients.add(item);
                continue;
            }
            List<String> ips = addresses(item.ips());
            String clusterKey = source.type() + "|" + item.label().toLowerCase(Locale.ROOT);
            String existing = item.kind() == Kind.CLUSTER ? clusters.get(clusterKey) : machineWith(ips, item.macs());
            if (existing != null && (JOINABLE.contains(item.kind()) || nodes.get(existing).kind == item.kind())) {
                join(nodes.get(existing), item, ips, source);
                placed.put(placedKey(integration, item.key()), existing);
                created.computeIfAbsent(integration, id -> new ArrayList<>()).add(existing);
                continue;
            }
            Node node = new Node(shortId(integration) + ":" + item.key(), item.kind(), item.label(), item.status(), item.hint());
            node.integrations.add(reference(source));
            node.ips.addAll(ips);
            node.macs.addAll(item.macs());
            node.ports.addAll(item.ports());
            node.facts.putAll(item.facts());
            nodes.put(node.id, node);
            index(node);
            if (item.kind() == Kind.CLUSTER) clusters.putIfAbsent(clusterKey, node.id);
            placed.put(placedKey(integration, item.key()), node.id);
            created.computeIfAbsent(integration, id -> new ArrayList<>()).add(node.id);
        }
        // Parents once every item has a node, since an item may come before the one it runs on.
        for (Item item : source.topology().items()) {
            if (item.kind() == Kind.CLIENT || item.parent() == null) continue;
            String nodeId = placed.get(placedKey(integration, item.key()));
            String parentId = placed.get(placedKey(integration, item.parent()));
            Node node = nodes.get(nodeId);
            // A joined item keeps the place the first integration gave the machine.
            if (node == null || parentId == null || !node.id.startsWith(shortId(integration) + ":") || node.parent != null) continue;
            if (!wouldLoop(nodeId, parentId)) node.parent = parentId;
        }
        for (Item client : clients) {
            String machine = machineWith(addresses(client.ips()), client.macs());
            String device = client.parent() == null ? null : placed.get(placedKey(integration, client.parent()));
            if (machine == null || device == null || machine.equals(device)) continue;
            links.add(new MapLink(device, machine, "network"));
            Object connection = client.facts().get("connection");
            if (connection != null) nodes.get(machine).facts.putIfAbsent("network", connection);
        }
    }

    private boolean wouldLoop(String nodeId, String parentId) {
        Set<String> seen = new HashSet<>();
        for (String at = parentId; at != null && seen.add(at); at = nodes.get(at) == null ? null : nodes.get(at).parent) {
            if (at.equals(nodeId)) return true;
        }
        return false;
    }

    /** Another integration's view of a machine already on the map: its details are added, its state counts too. */
    private void join(Node node, Item item, List<String> ips, Source source) {
        if (node.integrations.stream().noneMatch(ref -> ref.id().equals(source.integrationId()))) node.integrations.add(reference(source));
        item.facts().forEach(node.facts::putIfAbsent);
        node.ips.addAll(ips);
        node.macs.addAll(item.macs());
        // A machine that is off is not broken because what runs inside it is unreachable.
        if (node.status != Status.OFF) node.status = node.status.worse(item.status());
        index(node);
    }

    private void addService(Source source) {
        URI uri;
        try {
            uri = URI.create(source.url().trim());
        } catch (RuntimeException e) {
            uri = null;
        }
        String host = uri == null ? null : uri.getHost();
        String parent = null;
        if (host != null) {
            String ip = Objects.requireNonNullElse(resolve.apply(host), host).toLowerCase();
            parent = byIp.get(ip);
            if (parent == null) parent = hostNode(host, ip).id;
            int port = uri.getPort() >= 0 ? uri.getPort() : "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
            parent = containerFor(parent, port, source.type()).orElse(parent);
        }
        Node service = new Node("svc:" + source.integrationId(), Kind.SERVICE, source.name(), Status.OK, null);
        service.parent = parent;
        service.url = source.url();
        service.integrations.add(reference(source));
        service.facts.put("type", source.type().name());
        nodes.put(service.id, service);
    }

    /** A machine no integration describes, known only because a service's address points at it. */
    private Node hostNode(String host, String ip) {
        Node node = new Node("host:" + ip, Kind.HOST, host, Status.OK, null);
        if (!host.equalsIgnoreCase(ip)) node.facts.put("hostName", host);
        node.ips.add(ip);
        nodes.put(node.id, node);
        index(node);
        return node;
    }

    /**
     * The container on the machine the service most likely runs in: the one publishing the service's port, or else
     * the one whose image or name contains the integration's name (for containers on the host network).
     */
    private Optional<String> containerFor(String machine, int port, IntegrationType type) {
        List<Node> containers = nodes.values().stream().filter(node -> node.kind == Kind.CONTAINER && machine.equals(node.parent)).toList();
        Optional<String> byPort = containers.stream().filter(node -> node.ports.contains(port)).map(node -> node.id).findFirst();
        if (byPort.isPresent() || type == IntegrationType.CUSTOM) return byPort;
        String name = plain(type.name());
        return containers.stream().filter(node -> node.ports.isEmpty() && (plain(node.hint).contains(name) || plain(node.label).contains(name)))
                .map(node -> node.id).findFirst();
    }

    private static String plain(String text) {
        return text == null ? "" : text.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]", "");
    }

    /**
     * Each open problem goes to the node it is about: the machine or container of that integration whose name starts
     * its title, or else the integration's service. Acknowledged problems are listed but do not change the colour.
     */
    private void addProblems(List<ProblemResponse> problems) {
        for (ProblemResponse problem : problems) {
            if (problem.resolvedAt() != null || problem.integrationId() == null) continue;
            Node service = nodes.get("svc:" + problem.integrationId());
            if (service == null) continue;
            Node target = UNREACHABLE.equals(problem.source()) ? service : subjectOf(problem).orElse(service);
            boolean acknowledged = problem.acknowledgedAt() != null;
            target.problems.add(new MapProblem(problem.id(), problem.severity(), problem.title(), problem.detail(), acknowledged));
            if (!acknowledged) target.status = target.status.worse("warning".equals(problem.severity()) ? Status.WARNING : Status.ERROR);
        }
    }

    private Optional<Node> subjectOf(ProblemResponse problem) {
        String title = Objects.toString(problem.title(), "").toLowerCase(Locale.ROOT);
        return created.getOrDefault(problem.integrationId(), List.of()).stream().map(nodes::get)
                .filter(node -> {
                    String label = node.label.toLowerCase(Locale.ROOT);
                    return title.equals(label) || title.startsWith(label + " ");
                })
                .max(Comparator.comparingInt(node -> node.label.length()));
    }
}
