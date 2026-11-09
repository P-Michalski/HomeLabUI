package com.example.backend.application.service.integrations.proxmox;

import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.BackupJob;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.BackupOverview;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.ConfigEntry;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.GuestStats;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.HaEntry;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.HistoryPoint;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.LogEntry;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.NetworkInterface;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.NodeItems;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.NodeService;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.NodeStats;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.NodeUpdates;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.PhysicalDisk;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.Snapshot;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.UncoveredGuest;
import com.example.backend.application.dto.integrations.proxmox.ProxmoxDetailDtos.ZfsPool;
import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.BiFunction;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.proxmox.ProxmoxService.decimal;
import static com.example.backend.application.service.integrations.proxmox.ProxmoxService.segment;
import static com.example.backend.application.service.integrations.proxmox.ProxmoxService.text;
import static com.example.backend.application.service.integrations.proxmox.ProxmoxService.whole;

@Service
@RequiredArgsConstructor
public class ProxmoxDetailService {
    private static final Set<String> PERIODS = Set.of("hour", "day", "week", "month");
    private static final int LOG_ENTRIES = 40;

    // An allowlist, because a guest configuration can also hold secrets such as a cloud-init password.
    private static final List<String> VISIBLE_CONFIG_KEYS = List.of(
            "hostname", "ostype", "arch", "cores", "sockets", "cpu", "memory", "swap", "balloon",
            "bios", "machine", "agent", "unprivileged", "onboot", "tags"
    );
    private static final Pattern VISIBLE_CONFIG_DEVICE =
            Pattern.compile("^(scsi|sata|ide|virtio|efidisk|tpmstate|rootfs|mp|net)\\d*$");

    private final ProxmoxService proxmox;

    public List<WidgetOptionDto> getNodeOptions(Integration integration) {
        return proxmox.getNodes(integration).stream()
                .map(node -> new WidgetOptionDto(node.name(), node.name()))
                .toList();
    }

    public List<WidgetOptionDto> getGuestOptions(Integration integration) {
        return proxmox.getGuests(integration).stream()
                .sorted(Comparator.comparingLong(guest -> guest.vmid()))
                .map(guest -> new WidgetOptionDto(
                        String.valueOf(guest.vmid()),
                        (guest.name() == null ? "Guest" : guest.name()) + " (" + guest.vmid() + ")"))
                .toList();
    }

    public NodeStats getNodeStats(Integration integration, String node, String period) {
        return proxmox.withFailover(integration, client -> {
            requireNode(client, node);
            Map<String, Object> status = proxmox.fetchData(client, "/nodes/{node}/status", node);
            List<Map<String, Object>> history = proxmox.fetchData(client,
                    "/nodes/{node}/rrddata?timeframe={period}&cf=AVERAGE", node, safePeriod(period));
            return toNodeStats(node, status, history);
        });
    }

    public GuestStats getGuestStats(Integration integration, long vmid, String period) {
        return proxmox.withFailover(integration, client -> {
            Map<String, Object> guest = requireGuest(client, vmid);
            List<Map<String, Object>> history = proxmox.fetchData(client,
                    "/nodes/{node}/{type}/{vmid}/rrddata?timeframe={period}&cf=AVERAGE",
                    text(guest, "node"), text(guest, "type"), vmid, safePeriod(period));
            return toGuestStats(guest, history);
        });
    }

    public List<NodeItems<PhysicalDisk>> getDisks(Integration integration, List<String> nodes) {
        return forNodes(integration, nodes, (client, node) -> {
            List<Map<String, Object>> disks = proxmox.fetchData(client, "/nodes/{node}/disks/list", node);
            return disks.stream().map(ProxmoxDetailService::toDisk).toList();
        });
    }

    public List<NodeItems<NodeService>> getServices(Integration integration, List<String> nodes) {
        return forNodes(integration, nodes, (client, node) -> {
            List<Map<String, Object>> services = proxmox.fetchData(client, "/nodes/{node}/services", node);
            return toServices(services);
        });
    }

    public List<NodeItems<NetworkInterface>> getNetwork(Integration integration, List<String> nodes) {
        return forNodes(integration, nodes, (client, node) -> {
            List<Map<String, Object>> interfaces = proxmox.fetchData(client, "/nodes/{node}/network", node);
            return interfaces.stream()
                    .map(entry -> new NetworkInterface(
                            text(entry, "iface"),
                            text(entry, "type"),
                            whole(entry, "active") == 1,
                            text(entry, "cidr"),
                            text(entry, "gateway"),
                            text(entry, "bridge_ports")
                    ))
                    .sorted(Comparator.comparing(NetworkInterface::name))
                    .toList();
        });
    }

    public List<Snapshot> getSnapshots(Integration integration, long vmid) {
        return proxmox.withFailover(integration, client -> {
            Map<String, Object> guest = requireGuest(client, vmid);
            List<Map<String, Object>> snapshots = proxmox.fetchData(client, "/nodes/{node}/{type}/{vmid}/snapshot",
                    text(guest, "node"), text(guest, "type"), vmid);
            return toSnapshots(snapshots);
        });
    }

    public List<ConfigEntry> getGuestConfig(Integration integration, long vmid) {
        return proxmox.withFailover(integration, client -> {
            Map<String, Object> guest = requireGuest(client, vmid);
            Map<String, Object> config = proxmox.fetchData(client, "/nodes/{node}/{type}/{vmid}/config",
                    text(guest, "node"), text(guest, "type"), vmid);
            return toConfigEntries(config);
        });
    }

    public List<NodeUpdates> getUpdates(Integration integration) {
        return proxmox.withFailover(integration, client -> {
            List<Map<String, Object>> nodes = proxmox.fetchData(client, "/nodes");
            return nodes.stream()
                    .map(node -> fetchNodeUpdates(client, text(node, "node"), "online".equals(node.get("status"))))
                    .sorted(Comparator.comparing(NodeUpdates::node))
                    .toList();
        });
    }

    private NodeUpdates fetchNodeUpdates(RestClient client, String node, boolean online) {
        if (!online) {
            return new NodeUpdates(node, false, 0, 0);
        }

        try {
            List<Map<String, Object>> packages = proxmox.fetchData(client, "/nodes/{node}/apt/update", node);
            int proxmoxPackages = (int) packages.stream().filter(entry -> "Proxmox".equals(entry.get("Origin"))).count();
            return new NodeUpdates(node, true, packages.size(), proxmoxPackages);
        } catch (RestClientException e) {
            return new NodeUpdates(node, false, 0, 0);
        }
    }

    public List<LogEntry> getClusterLog(Integration integration) {
        return proxmox.withFailover(integration, client -> {
            List<Map<String, Object>> entries = proxmox.fetchData(client, "/cluster/log?max={max}", LOG_ENTRIES);
            return entries.stream()
                    .map(entry -> new LogEntry(
                            whole(entry, "time"),
                            text(entry, "node"),
                            text(entry, "user"),
                            text(entry, "tag"),
                            text(entry, "msg"),
                            (int) whole(entry, "pri")
                    ))
                    .sorted(Comparator.comparingLong(LogEntry::time).reversed())
                    .toList();
        });
    }

    public BackupOverview getBackups(Integration integration) {
        return proxmox.withFailover(integration, client -> {
            List<Map<String, Object>> jobs = proxmox.fetchData(client, "/cluster/backup");
            List<Map<String, Object>> uncovered = proxmox.fetchData(client, "/cluster/backup-info/not-backed-up");
            return toBackupOverview(jobs, uncovered);
        });
    }

    public List<ZfsPool> getZfsPools(Integration integration) {
        return proxmox.withFailover(integration, client -> {
            List<Map<String, Object>> nodes = proxmox.fetchData(client, "/nodes");
            List<ZfsPool> pools = new ArrayList<>();
            for (Map<String, Object> node : nodes) {
                if ("online".equals(node.get("status"))) {
                    pools.addAll(fetchNodePools(client, text(node, "node")));
                }
            }
            return pools;
        });
    }

    private List<ZfsPool> fetchNodePools(RestClient client, String node) {
        try {
            List<Map<String, Object>> pools = proxmox.fetchData(client, "/nodes/{node}/disks/zfs", node);
            return pools.stream()
                    .map(pool -> new ZfsPool(node, text(pool, "name"), text(pool, "health"),
                            whole(pool, "alloc"), whole(pool, "size"), (int) whole(pool, "frag")))
                    .toList();
        } catch (RestClientException e) {
            return List.of();
        }
    }

    public List<HaEntry> getHaStatus(Integration integration) {
        return proxmox.withFailover(integration, client -> {
            List<Map<String, Object>> entries = proxmox.fetchData(client, "/cluster/ha/status/current");
            return entries.stream()
                    .map(entry -> new HaEntry(text(entry, "id"), text(entry, "type"), text(entry, "status"), text(entry, "node")))
                    .toList();
        });
    }

    /** Each node is reported on its own, so one that is down does not hide the others. */
    private <T> List<NodeItems<T>> forNodes(Integration integration, List<String> nodes,
                                            BiFunction<RestClient, String, List<T>> fetch) {
        return proxmox.withFailover(integration, client -> {
            List<Map<String, Object>> known = proxmox.fetchData(client, "/nodes");
            Set<String> online = known.stream()
                    .filter(node -> "online".equals(node.get("status")))
                    .map(node -> text(node, "node"))
                    .collect(Collectors.toSet());
            return nodes.stream()
                    .map(node -> online.contains(node) ? fetchNode(client, node, fetch) : new NodeItems<T>(node, false, List.of()))
                    .toList();
        });
    }

    private <T> NodeItems<T> fetchNode(RestClient client, String node, BiFunction<RestClient, String, List<T>> fetch) {
        try {
            return new NodeItems<>(node, true, fetch.apply(client, node));
        } catch (RestClientException e) {
            return new NodeItems<>(node, false, List.of());
        }
    }

    private void requireNode(RestClient client, String node) {
        List<Map<String, Object>> nodes = proxmox.fetchData(client, "/nodes");
        boolean online = nodes.stream().anyMatch(entry -> node.equals(entry.get("node")) && "online".equals(entry.get("status")));
        if (!online) {
            throw new IllegalStateException("This node is offline or does not exist.");
        }
    }

    private Map<String, Object> requireGuest(RestClient client, long vmid) {
        List<Map<String, Object>> resources = proxmox.fetchData(client, "/cluster/resources");
        return ProxmoxService.findGuest(resources, vmid);
    }

    static String safePeriod(String period) {
        return PERIODS.contains(period) ? period : "hour";
    }

    @SuppressWarnings("unchecked")
    static NodeStats toNodeStats(String node, Map<String, Object> status, List<Map<String, Object>> history) {
        Map<String, Object> memory = (Map<String, Object>) status.getOrDefault("memory", Map.of());
        Map<String, Object> swap = (Map<String, Object>) status.getOrDefault("swap", Map.of());
        Map<String, Object> root = (Map<String, Object>) status.getOrDefault("rootfs", Map.of());
        Map<String, Object> cpu = (Map<String, Object>) status.getOrDefault("cpuinfo", Map.of());

        return new NodeStats(
                node,
                whole(status, "uptime"),
                decimal(status, "cpu"),
                text(cpu, "model"),
                (int) whole(cpu, "cpus"),
                whole(memory, "used"),
                whole(memory, "total"),
                whole(swap, "used"),
                whole(swap, "total"),
                whole(root, "used"),
                whole(root, "total"),
                (List<String>) status.getOrDefault("loadavg", List.of()),
                decimal(status, "wait"),
                segment(text(status, "pveversion"), "/", 1),
                segment(text(status, "kversion"), " ", 1),
                toHistory(history, "memused", "memtotal")
        );
    }

    static GuestStats toGuestStats(Map<String, Object> guest, List<Map<String, Object>> history) {
        return new GuestStats(
                whole(guest, "vmid"),
                text(guest, "name"),
                text(guest, "type"),
                text(guest, "node"),
                text(guest, "status"),
                whole(guest, "uptime"),
                decimal(guest, "cpu"),
                (int) whole(guest, "maxcpu"),
                whole(guest, "mem"),
                whole(guest, "maxmem"),
                whole(guest, "disk"),
                whole(guest, "maxdisk"),
                whole(guest, "netin"),
                whole(guest, "netout"),
                whole(guest, "diskread"),
                whole(guest, "diskwrite"),
                text(guest, "tags"),
                toHistory(history, "mem", "maxmem")
        );
    }

    /** Samples without a CPU value are periods when the node or guest was not reporting. */
    static List<HistoryPoint> toHistory(List<Map<String, Object>> samples, String memoryUsedKey, String memoryTotalKey) {
        return samples.stream()
                .filter(sample -> sample.get("cpu") instanceof Number)
                .map(sample -> new HistoryPoint(
                        whole(sample, "time"),
                        decimal(sample, "cpu"),
                        whole(sample, memoryUsedKey),
                        whole(sample, memoryTotalKey),
                        decimal(sample, "netin"),
                        decimal(sample, "netout"),
                        decimal(sample, "diskread"),
                        decimal(sample, "diskwrite"),
                        decimal(sample, "loadavg"),
                        decimal(sample, "iowait")
                ))
                .toList();
    }

    private static PhysicalDisk toDisk(Map<String, Object> disk) {
        return new PhysicalDisk(
                text(disk, "devpath"),
                text(disk, "model"),
                text(disk, "type"),
                whole(disk, "size"),
                text(disk, "health"),
                // Proxmox reports the remaining life here, or the text N/A when the disk does not expose it.
                disk.get("wearout") instanceof Number number ? number.intValue() : null
        );
    }

    /** Enabled services that are not running come first, because those are the ones worth looking at. */
    static List<NodeService> toServices(List<Map<String, Object>> services) {
        return services.stream()
                .map(service -> new NodeService(
                        text(service, "name"),
                        text(service, "desc"),
                        text(service, "state"),
                        "enabled".equals(service.get("unit-state"))
                ))
                .sorted(Comparator.comparing((NodeService service) -> !(service.enabled() && !"running".equals(service.state())))
                        .thenComparing(NodeService::name))
                .toList();
    }

    /** Proxmox always lists a "current" entry, which is the live state rather than a snapshot. */
    static List<Snapshot> toSnapshots(List<Map<String, Object>> snapshots) {
        return snapshots.stream()
                .filter(snapshot -> !"current".equals(snapshot.get("name")))
                .map(snapshot -> new Snapshot(
                        text(snapshot, "name"),
                        text(snapshot, "description"),
                        snapshot.get("snaptime") instanceof Number number ? number.longValue() : null,
                        text(snapshot, "parent")
                ))
                .sorted(Comparator.comparing(Snapshot::time, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    static List<ConfigEntry> toConfigEntries(Map<String, Object> config) {
        List<ConfigEntry> entries = new ArrayList<>();
        for (String key : VISIBLE_CONFIG_KEYS) {
            if (config.get(key) != null) {
                entries.add(new ConfigEntry(key, config.get(key).toString()));
            }
        }

        config.keySet().stream()
                .filter(key -> VISIBLE_CONFIG_DEVICE.matcher(key).matches())
                .sorted()
                .forEach(key -> entries.add(new ConfigEntry(key, config.get(key).toString())));
        return entries;
    }

    static BackupOverview toBackupOverview(List<Map<String, Object>> jobs, List<Map<String, Object>> uncovered) {
        return new BackupOverview(
                jobs.stream()
                        .map(job -> new BackupJob(
                                text(job, "id"),
                                whole(job, "enabled") == 1,
                                text(job, "schedule"),
                                text(job, "storage"),
                                whole(job, "all") == 1 ? "All guests" : text(job, "vmid"),
                                text(job, "comment")
                        ))
                        .toList(),
                uncovered.stream()
                        .map(guest -> new UncoveredGuest(whole(guest, "vmid"), text(guest, "name"), text(guest, "type")))
                        .sorted(Comparator.comparingLong(UncoveredGuest::vmid))
                        .toList()
        );
    }
}
