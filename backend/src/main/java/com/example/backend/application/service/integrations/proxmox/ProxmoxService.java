package com.example.backend.application.service.integrations.proxmox;

import com.example.backend.application.dto.integrations.proxmox.ProxmoxClusterOverviewDto;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxGuestDto;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxNodeDetailsDto;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxNodeDto;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxStorageDto;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxTaskDto;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.map.Topology;
import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Kind;
import com.example.backend.application.service.map.Topology.Status;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class ProxmoxService {
    private static final String API_ROOT = "/api2/json";
    private static final int MAX_TASKS = 25;
    private static final Set<String> HIDDEN_TASK_TYPES =
            Set.of("aptupdate", "vncshell", "vncproxy", "spiceshell", "spiceproxy", "termproxy");
    private static final Set<String> POWER_COMMANDS = Set.of("start", "shutdown", "stop", "reboot");
    /** Interfaces that are not the machine's own network: loopback and the bridges Docker and VPNs create inside it. */
    private static final Pattern INNER_INTERFACE = Pattern.compile("lo|docker\\d*|br-.*|veth.*|virbr.*|cni.*|flannel.*|hassio|tailscale.*|wg.*|zt.*");
    /** In a guest's network line ("virtio=BC:24:11:...,bridge=vmbr0" or "name=eth0,hwaddr=...,ip=192.168.1.5/24"). */
    private static final Pattern CONFIG_MAC = Pattern.compile("(?i)(?:^|,)(?:hwaddr|virtio|e1000|e1000e|rtl8139|vmxnet3)=([0-9a-f]{2}(?::[0-9a-f]{2}){5})");
    private static final Pattern CONFIG_IP = Pattern.compile("(?:^|,)ip=(\\d{1,3}(?:\\.\\d{1,3}){3})");

    private final IntegrationHttpClientFactory httpClientFactory;

    // Remembers the last node that answered, so a dead first node does not delay every request.
    private final Map<UUID, String> lastWorkingUrls = new ConcurrentHashMap<>();

    private RestClient buildClient(Integration integration, String url) {
        return httpClientFactory.getRestClientBuilder(integration, url).build();
    }

    static List<String> configuredUrls(Integration integration) {
        Set<String> urls = new LinkedHashSet<>();
        urls.add(integration.getUrl());
        if (integration.getSettings() != null
                && integration.getSettings().get("additionalUrls") instanceof List<?> additional) {
            additional.forEach(url -> urls.add(String.valueOf(url)));
        }
        return List.copyOf(urls);
    }

    private List<String> urlsInTryOrder(Integration integration) {
        List<String> configured = configuredUrls(integration);
        String lastWorking = integration.getId() == null ? null : lastWorkingUrls.get(integration.getId());
        if (lastWorking == null || !configured.contains(lastWorking)) {
            return configured;
        }

        List<String> ordered = new ArrayList<>(List.of(lastWorking));
        configured.stream().filter(url -> !url.equals(lastWorking)).forEach(ordered::add);
        return ordered;
    }

    /** Tries each node until one answers. Authorization errors are not retried, since every node would refuse. */
    <T> T withFailover(Integration integration, Function<RestClient, T> request) {
        RuntimeException lastFailure = null;

        for (String url : urlsInTryOrder(integration)) {
            try {
                T result = request.apply(buildClient(integration, url));
                if (integration.getId() != null) {
                    lastWorkingUrls.put(integration.getId(), url);
                }
                return result;
            } catch (ResourceAccessException | HttpServerErrorException e) {
                lastFailure = e;
            }
        }

        throw lastFailure;
    }

    @SuppressWarnings("unchecked")
    <T> T fetchData(RestClient client, String path, Object... uriVariables) {
        Map<String, Object> response = client.get()
                .uri(API_ROOT + path, uriVariables)
                .retrieve()
                .body(Map.class);

        if (response == null) {
            throw new IllegalStateException("Proxmox returned an empty response.");
        }
        return (T) response.get("data");
    }

    private List<Map<String, Object>> fetchResources(Integration integration) {
        return withFailover(integration, client -> fetchData(client, "/cluster/resources"));
    }

    /**
     * Checks every configured address, so a mistyped backup address is found now rather than during an outage.
     * Needs the Sys.Audit privilege, so a token without read access fails the test.
     */
    public void testConnection(Integration integration) {
        configuredUrls(integration).forEach(url -> fetchData(buildClient(integration, url), "/cluster/status"));
    }

    public ProxmoxClusterOverviewDto getClusterOverview(Integration integration) {
        return withFailover(integration, client -> {
            List<Map<String, Object>> status = fetchData(client, "/cluster/status");
            List<Map<String, Object>> resources = fetchData(client, "/cluster/resources");
            return toOverview(status, resources);
        });
    }

    public List<ProxmoxNodeDto> getNodes(Integration integration) {
        return fetchResources(integration).stream()
                .filter(resource -> "node".equals(resource.get("type")))
                .map(ProxmoxService::toNode)
                .sorted(Comparator.comparing(ProxmoxNodeDto::name))
                .toList();
    }

    public List<ProxmoxGuestDto> getGuests(Integration integration) {
        return toGuests(fetchResources(integration));
    }

    public List<ProxmoxStorageDto> getStorage(Integration integration) {
        return toStorage(fetchResources(integration));
    }

    public List<ProxmoxTaskDto> getTasks(Integration integration) {
        return toTasks(withFailover(integration, client -> fetchData(client, "/cluster/tasks")));
    }

    public List<ProxmoxNodeDetailsDto> getNodeDetails(Integration integration) {
        return withFailover(integration, client -> {
            List<Map<String, Object>> nodes = fetchData(client, "/nodes");

            return nodes.stream()
                    .map(node -> fetchNodeDetails(client, text(node, "node"), "online".equals(node.get("status"))))
                    .sorted(Comparator.comparing(ProxmoxNodeDetailsDto::name))
                    .toList();
        });
    }

    /** Addresses read from a guest: from the running system when possible, otherwise from its configuration. */
    record GuestAddresses(List<String> ips, List<String> macs) {
    }

    /**
     * The cluster, its servers and their guests, with the guests' addresses, for the homelab map. Addresses come from
     * the containers' interfaces and the virtual machines' guest agent; without an agent only the MAC is known.
     */
    public Topology getTopology(Integration integration) {
        return withFailover(integration, client -> {
            List<Map<String, Object>> status = fetchData(client, "/cluster/status");
            List<Map<String, Object>> resources = fetchData(client, "/cluster/resources");
            Map<Long, GuestAddresses> addresses = new LinkedHashMap<>();
            for (Map<String, Object> guest : guests(resources)) {
                addresses.put(whole(guest, "vmid"), guestAddresses(client, guest));
            }
            return toTopology(status, resources, addresses);
        });
    }

    private static List<Map<String, Object>> guests(List<Map<String, Object>> resources) {
        return resources.stream()
                .filter(resource -> "qemu".equals(resource.get("type")) || "lxc".equals(resource.get("type")))
                .filter(resource -> whole(resource, "template") != 1)
                .toList();
    }

    @SuppressWarnings("unchecked")
    private GuestAddresses guestAddresses(RestClient client, Map<String, Object> guest) {
        String node = text(guest, "node");
        String type = text(guest, "type");
        long vmid = whole(guest, "vmid");
        Set<String> ips = new LinkedHashSet<>();
        Set<String> macs = new LinkedHashSet<>();
        if ("running".equals(guest.get("status"))) {
            try {
                if ("lxc".equals(type)) {
                    List<Map<String, Object>> interfaces = fetchData(client, "/nodes/{node}/lxc/{vmid}/interfaces", node, vmid);
                    for (Map<String, Object> network : interfaces) {
                        if (INNER_INTERFACE.matcher(String.valueOf(text(network, "name"))).matches()) continue;
                        if (text(network, "inet") != null) ips.add(text(network, "inet").split("/")[0]);
                        if (text(network, "hwaddr") != null) macs.add(text(network, "hwaddr"));
                    }
                } else {
                    Map<String, Object> answer = fetchData(client, "/nodes/{node}/qemu/{vmid}/agent/network-get-interfaces", node, vmid);
                    Object result = answer == null ? null : answer.get("result");
                    for (Object item : result instanceof List<?> list ? list : List.of()) {
                        Map<String, Object> network = (Map<String, Object>) item;
                        if (INNER_INTERFACE.matcher(String.valueOf(text(network, "name"))).matches()) continue;
                        if (text(network, "hardware-address") != null) macs.add(text(network, "hardware-address"));
                        if (network.get("ip-addresses") instanceof List<?> addresses) {
                            for (Object address : addresses) {
                                Map<String, Object> entry = (Map<String, Object>) address;
                                if ("ipv4".equals(entry.get("ip-address-type"))) ips.add(text(entry, "ip-address"));
                            }
                        }
                    }
                }
            } catch (RestClientException e) {
                // No guest agent, or the token may not ask it: the configuration below still has the MAC.
            }
        }
        if (ips.isEmpty() || macs.isEmpty()) {
            try {
                Map<String, Object> config = fetchData(client, "/nodes/{node}/{type}/{vmid}/config", node, type, vmid);
                config.forEach((key, value) -> {
                    if (!key.matches("(net|ipconfig)\\d+")) return;
                    Matcher mac = CONFIG_MAC.matcher(String.valueOf(value));
                    if (mac.find()) macs.add(mac.group(1));
                    Matcher ip = CONFIG_IP.matcher(String.valueOf(value));
                    if (ip.find()) ips.add(ip.group(1));
                });
            } catch (RestClientException e) {
                // Without access to the configuration the guest is still shown, only without addresses.
            }
        }
        ips.removeIf(ip -> ip == null || ip.startsWith("127."));
        return new GuestAddresses(List.copyOf(ips), macs.stream().map(String::toLowerCase).toList());
    }

    static Topology toTopology(List<Map<String, Object>> status, List<Map<String, Object>> resources, Map<Long, GuestAddresses> addresses) {
        List<Item> items = new ArrayList<>();
        Map<String, Object> cluster = status.stream().filter(entry -> "cluster".equals(entry.get("type"))).findFirst().orElse(Map.of());
        String clusterKey = cluster.isEmpty() ? null : "cluster";
        if (clusterKey != null) {
            boolean quorate = whole(cluster, "quorate") == 1;
            items.add(Item.builder().key(clusterKey).kind(Kind.CLUSTER).label(text(cluster, "name"))
                    .status(quorate ? Status.OK : Status.ERROR).facts(Topology.facts("quorate", quorate, "nodes", whole(cluster, "nodes"))).build());
        }
        Map<String, String> nodeIps = new LinkedHashMap<>();
        status.stream().filter(entry -> "node".equals(entry.get("type")) && text(entry, "ip") != null)
                .forEach(entry -> nodeIps.put(text(entry, "name"), text(entry, "ip")));
        for (Map<String, Object> node : ofType(resources, "node")) {
            String name = text(node, "node");
            boolean online = "online".equals(node.get("status"));
            items.add(Item.builder().key("node/" + name).kind(Kind.SERVER).label(name)
                    .status(online ? Status.OK : Status.ERROR).parent(clusterKey)
                    .ips(nodeIps.containsKey(name) ? List.of(nodeIps.get(name)) : List.of())
                    .facts(online ? Topology.facts("cpu", decimal(node, "cpu"), "cpus", whole(node, "maxcpu"), "memoryUsed", whole(node, "mem"),
                            "memoryTotal", whole(node, "maxmem"), "uptime", whole(node, "uptime")) : Map.of())
                    .build());
        }
        for (Map<String, Object> guest : guests(resources)) {
            String state = text(guest, "status");
            boolean running = "running".equals(state);
            GuestAddresses found = addresses.getOrDefault(whole(guest, "vmid"), new GuestAddresses(List.of(), List.of()));
            items.add(Item.builder().key("guest/" + whole(guest, "vmid")).kind("qemu".equals(text(guest, "type")) ? Kind.VM : Kind.LXC)
                    .label(text(guest, "name")).status(running ? Status.OK : "stopped".equals(state) ? Status.OFF : Status.WARNING)
                    .parent("node/" + text(guest, "node")).ips(found.ips()).macs(found.macs()).hint(text(guest, "name"))
                    .facts(Topology.facts("vmid", whole(guest, "vmid"), "state", state, "cpu", running ? decimal(guest, "cpu") : null,
                            "cpus", whole(guest, "maxcpu"), "memoryUsed", running ? whole(guest, "mem") : null,
                            "memoryTotal", whole(guest, "maxmem"), "uptime", running ? whole(guest, "uptime") : null))
                    .build());
        }
        return new Topology(items);
    }

    /**
     * Sends a power command once. The guest's node and type come from the cluster rather than the caller,
     * and only the lookup fails over, because retrying the command could run it twice.
     */
    public void powerGuest(Integration integration, long vmid, String command) {
        if (!POWER_COMMANDS.contains(command)) {
            throw new IllegalStateException("Unsupported power command.");
        }

        record GuestLocation(RestClient client, Map<String, Object> guest) {
        }

        GuestLocation location = withFailover(integration, client -> {
            List<Map<String, Object>> resources = fetchData(client, "/cluster/resources");
            return new GuestLocation(client, findGuest(resources, vmid));
        });

        location.client().post()
                .uri(API_ROOT + "/nodes/{node}/{type}/{vmid}/status/{command}",
                        text(location.guest(), "node"), text(location.guest(), "type"), vmid, command)
                .retrieve()
                .toBodilessEntity();
    }

    static Map<String, Object> findGuest(List<Map<String, Object>> resources, long vmid) {
        return resources.stream()
                .filter(resource -> "qemu".equals(resource.get("type")) || "lxc".equals(resource.get("type")))
                .filter(resource -> whole(resource, "template") != 1 && whole(resource, "vmid") == vmid)
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("This virtual machine or container does not exist."));
    }

    @SuppressWarnings("unchecked")
    private ProxmoxNodeDetailsDto fetchNodeDetails(RestClient client, String name, boolean online) {
        if (!online) {
            return new ProxmoxNodeDetailsDto(name, false, null, null, null, List.of(), 0, 0);
        }

        try {
            Map<String, Object> status = fetchData(client, "/nodes/{node}/status", name);
            Map<String, Object> swap = (Map<String, Object>) status.getOrDefault("swap", Map.of());
            Map<String, Object> cpu = (Map<String, Object>) status.getOrDefault("cpuinfo", Map.of());

            return new ProxmoxNodeDetailsDto(
                    name,
                    true,
                    segment(text(status, "pveversion"), "/", 1),
                    segment(text(status, "kversion"), " ", 1),
                    text(cpu, "model"),
                    (List<String>) status.getOrDefault("loadavg", List.of()),
                    whole(swap, "used"),
                    whole(swap, "total")
            );
        } catch (RestClientException e) {
            return new ProxmoxNodeDetailsDto(name, false, null, null, null, List.of(), 0, 0);
        }
    }

    static ProxmoxClusterOverviewDto toOverview(List<Map<String, Object>> status, List<Map<String, Object>> resources) {
        Map<String, Object> cluster = status.stream()
                .filter(entry -> "cluster".equals(entry.get("type")))
                .findFirst()
                .orElse(Map.of());

        List<Map<String, Object>> nodes = ofType(resources, "node");
        List<Map<String, Object>> onlineNodes = nodes.stream().filter(n -> "online".equals(n.get("status"))).toList();
        List<Map<String, Object>> vms = guestsOfType(resources, "qemu");
        List<Map<String, Object>> containers = guestsOfType(resources, "lxc");

        double usedCores = onlineNodes.stream().mapToDouble(n -> decimal(n, "cpu") * decimal(n, "maxcpu")).sum();
        double totalCores = onlineNodes.stream().mapToDouble(n -> decimal(n, "maxcpu")).sum();

        return new ProxmoxClusterOverviewDto(
                text(cluster, "name"),
                // A standalone server has no cluster entry and cannot lose quorum.
                cluster.isEmpty() || whole(cluster, "quorate") == 1,
                onlineNodes.size(),
                nodes.size(),
                countRunning(vms),
                vms.size(),
                countRunning(containers),
                containers.size(),
                totalCores > 0 ? usedCores / totalCores : 0,
                onlineNodes.stream().mapToLong(n -> whole(n, "mem")).sum(),
                onlineNodes.stream().mapToLong(n -> whole(n, "maxmem")).sum()
        );
    }

    private static ProxmoxNodeDto toNode(Map<String, Object> node) {
        return new ProxmoxNodeDto(
                text(node, "node"),
                "online".equals(node.get("status")),
                decimal(node, "cpu"),
                (int) whole(node, "maxcpu"),
                whole(node, "mem"),
                whole(node, "maxmem"),
                whole(node, "disk"),
                whole(node, "maxdisk"),
                whole(node, "uptime")
        );
    }

    static List<ProxmoxGuestDto> toGuests(List<Map<String, Object>> resources) {
        return resources.stream()
                .filter(resource -> "qemu".equals(resource.get("type")) || "lxc".equals(resource.get("type")))
                .filter(resource -> whole(resource, "template") != 1)
                .map(guest -> new ProxmoxGuestDto(
                        whole(guest, "vmid"),
                        text(guest, "name"),
                        text(guest, "type"),
                        text(guest, "node"),
                        text(guest, "status"),
                        decimal(guest, "cpu"),
                        whole(guest, "mem"),
                        whole(guest, "maxmem"),
                        whole(guest, "uptime")
                ))
                .sorted(Comparator.comparing((ProxmoxGuestDto guest) -> !"running".equals(guest.status()))
                        .thenComparingLong(ProxmoxGuestDto::vmid))
                .toList();
    }

    /** Proxmox lists shared storage once per node, so it is reduced to a single entry. */
    static List<ProxmoxStorageDto> toStorage(List<Map<String, Object>> resources) {
        Map<String, ProxmoxStorageDto> storage = new LinkedHashMap<>();

        for (Map<String, Object> resource : ofType(resources, "storage")) {
            boolean shared = whole(resource, "shared") == 1;
            String node = shared ? null : text(resource, "node");
            String name = text(resource, "storage");

            storage.putIfAbsent(name + "/" + node, new ProxmoxStorageDto(
                    name,
                    node,
                    text(resource, "plugintype"),
                    "available".equals(resource.get("status")),
                    whole(resource, "disk"),
                    whole(resource, "maxdisk")
            ));
        }

        return storage.values().stream()
                .sorted(Comparator.comparing(ProxmoxStorageDto::name)
                        .thenComparing(ProxmoxStorageDto::node, Comparator.nullsFirst(Comparator.naturalOrder())))
                .toList();
    }

    static List<ProxmoxTaskDto> toTasks(List<Map<String, Object>> tasks) {
        return tasks.stream()
                .filter(task -> !HIDDEN_TASK_TYPES.contains(text(task, "type")))
                .sorted(Comparator.comparingLong((Map<String, Object> task) -> whole(task, "starttime")).reversed())
                .limit(MAX_TASKS)
                .map(ProxmoxService::toTask)
                .toList();
    }

    private static ProxmoxTaskDto toTask(Map<String, Object> task) {
        String status = text(task, "status");
        boolean finished = task.get("endtime") != null;

        return new ProxmoxTaskDto(
                text(task, "upid"),
                text(task, "type"),
                text(task, "id"),
                text(task, "node"),
                text(task, "user"),
                taskResult(status, finished),
                "OK".equals(status) ? null : status,
                whole(task, "starttime"),
                finished ? whole(task, "endtime") : null
        );
    }

    private static String taskResult(String status, boolean finished) {
        if (!finished) {
            return "RUNNING";
        }
        if ("OK".equals(status)) {
            return "OK";
        }
        return status != null && status.startsWith("WARNINGS") ? "WARNING" : "FAILED";
    }

    private static List<Map<String, Object>> ofType(List<Map<String, Object>> resources, String type) {
        return resources.stream().filter(resource -> type.equals(resource.get("type"))).toList();
    }

    private static List<Map<String, Object>> guestsOfType(List<Map<String, Object>> resources, String type) {
        return ofType(resources, type).stream().filter(guest -> whole(guest, "template") != 1).toList();
    }

    private static int countRunning(List<Map<String, Object>> guests) {
        return (int) guests.stream().filter(guest -> "running".equals(guest.get("status"))).count();
    }

    static String text(Map<String, Object> values, String key) {
        Object value = values.get(key);
        return value == null ? null : value.toString();
    }

    static double decimal(Map<String, Object> values, String key) {
        return values.get(key) instanceof Number number ? number.doubleValue() : 0;
    }

    static long whole(Map<String, Object> values, String key) {
        return values.get(key) instanceof Number number ? number.longValue() : 0;
    }

    static String segment(String value, String separator, int index) {
        if (value == null) {
            return null;
        }
        String[] parts = value.split(separator);
        return parts.length > index ? parts[index] : value;
    }
}
