package com.example.backend.application.service.integrations.truenas;

import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Alert;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.App;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.AppsOverview;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.BootEnvironment;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Dataset;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Device;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Disk;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.DiskHealth;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Guest;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.History;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Job;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.LiveStats;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.NetworkInterface;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Pool;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.PoolDetails;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.ProtectionTask;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.ScanInfo;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Service;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Share;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.SystemInfo;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.UpdateStatus;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Vdev;
import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@org.springframework.stereotype.Service
@RequiredArgsConstructor
public class TrueNasService {
    private static final Map<String, String> PERIOD_UNITS = Map.of("hour", "HOUR", "day", "DAY", "week", "WEEK", "month", "MONTH");
    private static final List<String> TOPOLOGY_CATEGORIES = List.of("data", "log", "cache", "spare", "special", "dedup");
    private static final Set<String> ALERT_ORDER_LOW = Set.of("INFO", "NOTICE");
    private static final Pattern FLASH_DEVICE = Pattern.compile("^(nvme\\d+n\\d+|mmcblk\\d+)(p\\d+)?$");
    private static final Pattern SCSI_DEVICE = Pattern.compile("^([a-z]+?)\\d*$");
    private static final Pattern EMMC_HARDWARE_PARTITION = Pattern.compile("^mmcblk\\d+(boot\\d+|rpmb)$");
    private static final int HISTORY_POINTS = 120;
    private static final int JOB_LIMIT = 15;
    private static final int KILOBITS_TO_BYTES = 125;

    private final TrueNasClient client;

    public void testConnection(Integration integration) {
        client.call(integration, "system.version");
    }

    public SystemInfo getSystemInfo(Integration integration) {
        Map<String, Object> info = client.map(integration, "system.info");
        return toSystemInfo(info, String.valueOf(client.call(integration, "system.state")));
    }

    public LiveStats getLiveStats(Integration integration) {
        return toLiveStats(client.latestRealtimeSample(integration));
    }

    public History getHistory(Integration integration, String period) {
        long memoryTotal = whole(client.map(integration, "system.info"), "physmem");

        List<Map<String, Object>> graphs = new ArrayList<>(List.of(
                Map.of("name", "cpu"), Map.of("name", "memory"), Map.of("name", "cputemp")));
        for (Map<String, Object> networkInterface : client.list(integration, "interface.query")) {
            graphs.add(Map.of("name", "interface", "identifier", text(networkInterface, "name")));
        }

        return toHistory(client.list(integration, "reporting.netdata_get_data", graphs, Map.of("unit", historyUnit(period))), memoryTotal);
    }

    static String historyUnit(String period) {
        return period == null ? "HOUR" : PERIOD_UNITS.getOrDefault(period, "HOUR");
    }

    private List<Map<String, Object>> allPools(Integration integration) {
        return client.list(integration, "pool.query");
    }

    public List<Pool> getPools(Integration integration) {
        List<Pool> pools = new ArrayList<>(allPools(integration).stream().map(pool -> toPool(pool, false)).toList());
        pools.sort(Comparator.comparing(Pool::name));
        pools.add(toPool(client.map(integration, "boot.get_state"), true));
        return pools;
    }

    public List<WidgetOptionDto> getPoolOptions(Integration integration) {
        return getPools(integration).stream()
                .map(pool -> new WidgetOptionDto(pool.name(), pool.system() ? pool.name() + " (system)" : pool.name()))
                .toList();
    }

    public PoolDetails getPoolDetails(Integration integration, String name) {
        Map<String, Object> boot = client.map(integration, "boot.get_state");
        if (name.equals(boot.get("name"))) {
            return new PoolDetails(toPool(boot, true), toVdevs(boot));
        }

        List<Map<String, Object>> matches = client.list(integration, "pool.query", List.of(List.of("name", "=", name)));
        if (matches.isEmpty()) {
            throw new IllegalStateException("This pool does not exist.");
        }
        return new PoolDetails(toPool(matches.get(0), false), toVdevs(matches.get(0)));
    }

    public List<Dataset> getDatasets(Integration integration) {
        return toDatasets(client.list(integration, "pool.dataset.query",
                List.of(), Map.of("extra", Map.of("flat", true, "retrieve_children", false))));
    }

    private List<Map<String, Object>> physicalDisks(Integration integration) {
        return client.list(integration, "disk.query", List.of(), Map.of("extra", Map.of("pools", true))).stream()
                .filter(disk -> !EMMC_HARDWARE_PARTITION.matcher(String.valueOf(disk.get("name"))).matches())
                .toList();
    }

    public List<Disk> getDisks(Integration integration) {
        Map<String, Object> temperatures = client.map(integration, "disk.temperatures");
        return physicalDisks(integration).stream()
                .map(disk -> new Disk(
                        text(disk, "name"),
                        text(disk, "model"),
                        text(disk, "serial"),
                        whole(disk, "size"),
                        text(disk, "type"),
                        text(disk, "pool"),
                        temperature(temperatures.get(text(disk, "name")))
                ))
                .sorted(Comparator.comparing(Disk::name))
                .toList();
    }

    public List<DiskHealth> getDiskHealth(Integration integration) {
        List<Map<String, Object>> disks = physicalDisks(integration);
        List<String> names = disks.stream().map(disk -> text(disk, "name")).toList();

        List<Map<String, Object>> pools = new ArrayList<>(allPools(integration));
        pools.add(client.map(integration, "boot.get_state"));
        Map<String, Device> devices = devicesByDisk(pools);

        return toDiskHealth(disks, devices, client.map(integration, "disk.temperatures"),
                client.map(integration, "disk.temperature_agg", names, 7));
    }

    public List<Alert> getAlerts(Integration integration) {
        return toAlerts(client.list(integration, "alert.list"));
    }

    public List<Service> getServices(Integration integration) {
        return client.list(integration, "service.query").stream()
                .map(service -> new Service(text(service, "service"), "RUNNING".equals(service.get("state")), flag(service, "enable")))
                .sorted(Comparator.comparing(Service::name))
                .toList();
    }

    public List<Share> getShares(Integration integration) {
        List<Share> shares = new ArrayList<>();
        for (Map<String, Object> share : client.list(integration, "sharing.smb.query")) {
            shares.add(new Share("SMB", text(share, "name"), text(share, "path"), flag(share, "enabled"), flag(share, "readonly"), flag(share, "locked")));
        }
        for (Map<String, Object> share : client.list(integration, "sharing.nfs.query")) {
            shares.add(new Share("NFS", text(share, "path"), text(share, "path"), flag(share, "enabled"), flag(share, "ro"), flag(share, "locked")));
        }
        return shares;
    }

    public AppsOverview getApps(Integration integration) {
        Map<String, Object> docker = client.map(integration, "docker.status");
        List<App> apps = client.list(integration, "app.query").stream()
                .map(app -> new App(text(app, "name"), text(app, "state"), text(app, "human_version"),
                        flag(app, "upgrade_available"), flag(app, "image_updates_available")))
                .sorted(Comparator.comparing(App::name))
                .toList();
        return new AppsOverview(text(docker, "status"), text(docker, "description"), apps);
    }

    public List<Guest> getGuests(Integration integration) {
        List<Guest> guests = new ArrayList<>();
        for (Map<String, Object> vm : client.list(integration, "vm.query")) {
            int vcpus = (int) (whole(vm, "vcpus") * whole(vm, "cores") * whole(vm, "threads"));
            guests.add(new Guest(text(vm, "name"), "VM", text(child(vm, "status"), "state"), vcpus,
                    whole(vm, "memory") * 1024 * 1024, flag(vm, "autostart")));
        }
        for (Map<String, Object> container : client.list(integration, "container.query")) {
            guests.add(new Guest(text(container, "name"), "Container", text(child(container, "status"), "state"), null, null, flag(container, "autostart")));
        }
        guests.sort(Comparator.comparing(Guest::name));
        return guests;
    }

    public List<ProtectionTask> getProtectionTasks(Integration integration) {
        return toProtectionTasks(
                client.list(integration, "pool.snapshottask.query"),
                client.list(integration, "replication.query"),
                client.list(integration, "cloudsync.query"),
                client.list(integration, "pool.scrub.query")
        );
    }

    public List<NetworkInterface> getNetwork(Integration integration) {
        return toNetwork(client.list(integration, "interface.query"), child(client.latestRealtimeSample(integration), "interfaces"));
    }

    /**
     * Upgrades one app to its newest version (or pulls its new images), as the app's "Update" button does. TrueNAS runs
     * it as a job and answers at once; the update center follows the app list to see it finish.
     */
    public void upgradeApp(Integration integration, String name) {
        if (name == null || !name.matches("[a-z0-9][a-z0-9-]{0,62}")) {
            throw new IllegalStateException("That is not a TrueNAS app name.");
        }
        App app = getApps(integration).apps().stream().filter(candidate -> name.equals(candidate.name())).findFirst()
                .orElseThrow(() -> new IllegalStateException("TrueNAS has no app called " + name + "."));
        if (!app.upgradeAvailable() && !app.imageUpdatesAvailable()) {
            throw new IllegalStateException(name + " is already up to date.");
        }
        client.call(integration, "app.upgrade", name, Map.of());
    }

    public UpdateStatus getUpdateStatus(Integration integration) {
        return toUpdateStatus(client.map(integration, "update.status"), String.valueOf(client.call(integration, "system.version")));
    }

    public List<Job> getJobs(Integration integration) {
        return client.list(integration, "core.get_jobs", List.of(), Map.of("limit", JOB_LIMIT, "order_by", List.of("-id"))).stream()
                .filter(job -> !flag(job, "transient"))
                .map(job -> new Job(
                        whole(job, "id"),
                        job.get("description") instanceof String description && !description.isBlank() ? description : text(job, "method"),
                        text(job, "state"),
                        child(job, "progress").get("percent") instanceof Number percent ? percent.doubleValue() : null,
                        epochSeconds(job.get("time_started")),
                        epochSeconds(job.get("time_finished")),
                        text(job, "error")
                ))
                .toList();
    }

    public List<BootEnvironment> getBootEnvironments(Integration integration) {
        return client.list(integration, "boot.environment.query").stream()
                .map(environment -> new BootEnvironment(text(environment, "id"), flag(environment, "active"), flag(environment, "activated"),
                        epochSeconds(environment.get("created")), whole(environment, "used_bytes"), flag(environment, "keep")))
                .sorted(Comparator.comparing(BootEnvironment::created, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    static SystemInfo toSystemInfo(Map<String, Object> info, String state) {
        List<Double> load = info.get("loadavg") instanceof List<?> values
                ? values.stream().map(value -> value instanceof Number number ? number.doubleValue() : 0d).toList()
                : List.of();
        return new SystemInfo(
                text(info, "hostname"),
                text(info, "version"),
                state,
                text(info, "model"),
                (int) whole(info, "cores"),
                whole(info, "physmem"),
                flag(info, "ecc_memory"),
                whole(info, "uptime_seconds"),
                load,
                text(info, "system_manufacturer"),
                text(info, "system_product")
        );
    }

    static LiveStats toLiveStats(Map<String, Object> sample) {
        Map<String, Object> cpu = child(child(sample, "cpu"), "cpu");
        Map<String, Object> memory = child(sample, "memory");
        Map<String, Object> disks = child(sample, "disks");

        double in = 0;
        double out = 0;
        for (Object value : child(sample, "interfaces").values()) {
            if (value instanceof Map<?, ?> networkInterface) {
                in += networkInterface.get("received_bytes_rate") instanceof Number rate ? rate.doubleValue() : 0;
                out += networkInterface.get("sent_bytes_rate") instanceof Number rate ? rate.doubleValue() : 0;
            }
        }

        return new LiveStats(
                decimal(cpu, "usage"),
                cpu.get("temp") instanceof Number temperature ? temperature.doubleValue() : null,
                whole(memory, "physical_memory_total"),
                whole(memory, "physical_memory_available"),
                whole(memory, "arc_size"),
                decimal(disks, "read_bytes"),
                decimal(disks, "write_bytes"),
                in,
                out
        );
    }

    /** The server sends one sample per second, which is far more detail than a small chart can show. */
    static History toHistory(List<Map<String, Object>> graphs, long memoryTotal) {
        long start = graphs.stream().mapToLong(graph -> whole(graph, "start")).filter(value -> value > 0).min().orElse(0);
        long end = graphs.stream().mapToLong(graph -> whole(graph, "end")).max().orElse(start);

        Double[] cpu = new Double[HISTORY_POINTS];
        Double[] available = new Double[HISTORY_POINTS];
        Double[] temperature = new Double[HISTORY_POINTS];
        Double[] networkIn = new Double[HISTORY_POINTS];
        Double[] networkOut = new Double[HISTORY_POINTS];

        for (Map<String, Object> graph : graphs) {
            switch (String.valueOf(graph.get("name"))) {
                case "cpu" -> cpu = bucket(graph, 1, start, end);
                case "memory" -> available = bucket(graph, 1, start, end);
                case "cputemp" -> temperature = bucket(graph, 1, start, end);
                case "interface" -> {
                    addInto(networkIn, bucket(graph, 1, start, end));
                    addInto(networkOut, bucket(graph, 2, start, end));
                }
                default -> {
                }
            }
        }

        List<Long> times = new ArrayList<>();
        for (int i = 0; i < HISTORY_POINTS; i++) {
            times.add(start + (long) ((i + 0.5) * (end - start) / HISTORY_POINTS));
        }

        return new History(
                times,
                filled(cpu),
                filled(available).stream().map(value -> Math.max(0, memoryTotal - value)).toList(),
                Arrays.stream(temperature).allMatch(java.util.Objects::isNull) ? List.of() : filled(temperature),
                filled(networkIn).stream().map(value -> value * KILOBITS_TO_BYTES).toList(),
                filled(networkOut).stream().map(value -> value * KILOBITS_TO_BYTES).toList(),
                memoryTotal
        );
    }

    private static Double[] bucket(Map<String, Object> graph, int column, long start, long end) {
        double[] sums = new double[HISTORY_POINTS];
        int[] counts = new int[HISTORY_POINTS];
        if (graph.get("data") instanceof List<?> rows && end > start) {
            for (Object row : rows) {
                if (row instanceof List<?> values && values.size() > column
                        && values.get(0) instanceof Number time && values.get(column) instanceof Number value) {
                    int index = (int) Math.min(HISTORY_POINTS - 1, Math.max(0, (time.longValue() - start) * HISTORY_POINTS / (end - start)));
                    sums[index] += value.doubleValue();
                    counts[index]++;
                }
            }
        }

        Double[] buckets = new Double[HISTORY_POINTS];
        for (int i = 0; i < HISTORY_POINTS; i++) {
            buckets[i] = counts[i] > 0 ? sums[i] / counts[i] : null;
        }
        return buckets;
    }

    private static void addInto(Double[] total, Double[] values) {
        for (int i = 0; i < total.length; i++) {
            if (values[i] != null) {
                total[i] = (total[i] == null ? 0 : total[i]) + values[i];
            }
        }
    }

    /** Gaps repeat the previous value, so a short outage does not draw as a drop to zero. */
    private static List<Double> filled(Double[] values) {
        List<Double> result = new ArrayList<>(values.length);
        double previous = Arrays.stream(values).filter(java.util.Objects::nonNull).findFirst().orElse(0d);
        for (Double value : values) {
            previous = value != null ? value : previous;
            result.add(previous);
        }
        return result;
    }

    static Pool toPool(Map<String, Object> pool, boolean system) {
        List<Vdev> vdevs = toVdevs(pool);
        long errors = vdevs.stream().flatMap(vdev -> vdev.devices().stream())
                .mapToLong(device -> device.readErrors() + device.writeErrors() + device.checksumErrors())
                .sum();
        int disks = vdevs.stream().mapToInt(vdev -> vdev.devices().size()).sum();

        Map<String, Object> scan = child(pool, "scan");
        ScanInfo lastScan = scan.isEmpty() ? null : new ScanInfo(
                text(scan, "function"), text(scan, "state"), epochSeconds(scan.get("end_time")), whole(scan, "errors"), decimal(scan, "percentage"));

        return new Pool(
                text(pool, "name"),
                text(pool, "status"),
                flag(pool, "healthy"),
                flag(pool, "warning"),
                whole(pool, "size"),
                whole(pool, "allocated"),
                whole(pool, "free"),
                wholeFromText(pool.get("fragmentation")),
                errors,
                vdevs.size(),
                disks,
                lastScan,
                system
        );
    }

    @SuppressWarnings("unchecked")
    static List<Vdev> toVdevs(Map<String, Object> pool) {
        Map<String, Object> topology = child(pool, "topology");
        List<Vdev> vdevs = new ArrayList<>();
        for (String category : TOPOLOGY_CATEGORIES) {
            if (topology.get(category) instanceof List<?> entries) {
                for (Object entry : entries) {
                    Map<String, Object> vdev = (Map<String, Object>) entry;
                    List<Device> devices = new ArrayList<>();
                    collectDevices(vdev, devices);
                    vdevs.add(new Vdev(category, text(vdev, "type"), text(vdev, "status"), devices));
                }
            }
        }
        return vdevs;
    }

    @SuppressWarnings("unchecked")
    private static void collectDevices(Map<String, Object> node, List<Device> devices) {
        List<?> children = node.get("children") instanceof List<?> list ? list : List.of();
        if (children.isEmpty()) {
            Map<String, Object> stats = child(node, "stats");
            String device = node.get("device") != null ? text(node, "device") : text(node, "name");
            devices.add(new Device(device, text(node, "status"), whole(stats, "read_errors"), whole(stats, "write_errors"), whole(stats, "checksum_errors")));
            return;
        }
        for (Object entry : children) {
            collectDevices((Map<String, Object>) entry, devices);
        }
    }

    /** Pools name partitions such as sda1 or mmcblk0p3, while disks are listed by whole device. */
    static String diskOfDevice(String device) {
        if (device == null) {
            return null;
        }
        String name = device.substring(device.lastIndexOf('/') + 1);
        Matcher flash = FLASH_DEVICE.matcher(name);
        if (flash.matches()) {
            return flash.group(1);
        }
        Matcher scsi = SCSI_DEVICE.matcher(name);
        return scsi.matches() ? scsi.group(1) : name;
    }

    private static Map<String, Device> devicesByDisk(List<Map<String, Object>> pools) {
        Map<String, Device> devices = new HashMap<>();
        for (Map<String, Object> pool : pools) {
            for (Vdev vdev : toVdevs(pool)) {
                for (Device device : vdev.devices()) {
                    devices.put(diskOfDevice(device.name()), device);
                }
            }
        }
        return devices;
    }

    static List<DiskHealth> toDiskHealth(List<Map<String, Object>> disks, Map<String, Device> devices,
                                         Map<String, Object> temperatures, Map<String, Object> temperatureHistory) {
        return disks.stream()
                .map(disk -> {
                    String name = text(disk, "name");
                    Device device = devices.get(name);
                    return new DiskHealth(
                            name,
                            text(disk, "model"),
                            text(disk, "pool"),
                            device == null ? null : device.status(),
                            device == null ? 0 : device.readErrors(),
                            device == null ? 0 : device.writeErrors(),
                            device == null ? 0 : device.checksumErrors(),
                            temperature(temperatures.get(name)),
                            child(temperatureHistory, name).get("max") instanceof Number max ? max.doubleValue() : null
                    );
                })
                .sorted(Comparator.comparing(TrueNasService::needsAttention).reversed().thenComparing(DiskHealth::name))
                .toList();
    }

    private static boolean needsAttention(DiskHealth disk) {
        boolean degraded = disk.status() != null && !"ONLINE".equals(disk.status());
        return degraded || disk.readErrors() + disk.writeErrors() + disk.checksumErrors() > 0;
    }

    private static Double temperature(Object value) {
        return value instanceof Number number ? number.doubleValue() : null;
    }

    /** ZFS keeps internal datasets under names starting with a dot. They are not the user's data. */
    static List<Dataset> toDatasets(List<Map<String, Object>> datasets) {
        return datasets.stream()
                .filter(dataset -> Arrays.stream(String.valueOf(dataset.get("name")).split("/")).noneMatch(part -> part.startsWith(".")))
                .map(dataset -> new Dataset(
                        text(dataset, "name"),
                        text(dataset, "pool"),
                        text(dataset, "type"),
                        parsedWhole(dataset, "used"),
                        parsedWhole(dataset, "available"),
                        text(child(dataset, "compressratio"), "value"),
                        flag(dataset, "encrypted"),
                        flag(dataset, "locked")
                ))
                .sorted(Comparator.comparing(Dataset::name))
                .toList();
    }

    static List<Alert> toAlerts(List<Map<String, Object>> alerts) {
        return alerts.stream()
                .map(alert -> new Alert(text(alert, "uuid"), text(alert, "level"), text(alert, "formatted"),
                        epochSeconds(alert.get("datetime")), flag(alert, "dismissed")))
                .sorted(Comparator.comparing(Alert::dismissed)
                        .thenComparing(alert -> ALERT_ORDER_LOW.contains(alert.level()))
                        .thenComparing(Alert::time, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    static List<ProtectionTask> toProtectionTasks(List<Map<String, Object>> snapshots, List<Map<String, Object>> replications,
                                                  List<Map<String, Object>> cloudSyncs, List<Map<String, Object>> scrubs) {
        List<ProtectionTask> tasks = new ArrayList<>();
        for (Map<String, Object> task : snapshots) {
            Map<String, Object> state = child(task, "state");
            tasks.add(new ProtectionTask("Snapshot", text(task, "dataset"), flag(task, "enabled"), text(state, "state"), epochSeconds(state.get("datetime")), schedule(task)));
        }
        for (Map<String, Object> task : replications) {
            Map<String, Object> state = child(task, "state");
            tasks.add(new ProtectionTask("Replication", text(task, "name"), flag(task, "enabled"), text(state, "state"), epochSeconds(state.get("datetime")), schedule(task)));
        }
        for (Map<String, Object> task : cloudSyncs) {
            Map<String, Object> job = child(task, "job");
            tasks.add(new ProtectionTask("Cloud sync", text(task, "description"), flag(task, "enabled"), text(job, "state"), epochSeconds(job.get("time_finished")), schedule(task)));
        }
        for (Map<String, Object> task : scrubs) {
            tasks.add(new ProtectionTask("Scrub", text(task, "pool_name"), flag(task, "enabled"), null, null, schedule(task)));
        }
        return tasks;
    }

    private static String schedule(Map<String, Object> task) {
        Map<String, Object> schedule = child(task, "schedule");
        if (schedule.isEmpty()) {
            return null;
        }
        return String.join(" ", cron(schedule, "minute"), cron(schedule, "hour"), cron(schedule, "dom"), cron(schedule, "month"), cron(schedule, "dow"));
    }

    private static String cron(Map<String, Object> schedule, String field) {
        return schedule.get(field) == null ? "*" : schedule.get(field).toString();
    }

    @SuppressWarnings("unchecked")
    static List<NetworkInterface> toNetwork(List<Map<String, Object>> interfaces, Map<String, Object> liveInterfaces) {
        return interfaces.stream()
                .map(networkInterface -> {
                    String name = text(networkInterface, "name");
                    Map<String, Object> state = child(networkInterface, "state");
                    Map<String, Object> live = child(liveInterfaces, name);
                    List<String> addresses = state.get("aliases") instanceof List<?> aliases
                            ? aliases.stream().map(alias -> (Map<String, Object>) alias)
                            .filter(alias -> !String.valueOf(alias.get("type")).equals("LINK"))
                            .filter(alias -> !String.valueOf(alias.get("address")).startsWith("fe80:"))
                            .map(alias -> alias.get("address") + "/" + alias.get("netmask"))
                            .toList()
                            : List.of();
                    return new NetworkInterface(
                            name,
                            "LINK_STATE_UP".equals(state.get("link_state")),
                            live.get("speed") instanceof Number speed ? speed.intValue() : null,
                            addresses,
                            live.get("received_bytes_rate") instanceof Number rate ? rate.doubleValue() : null,
                            live.get("sent_bytes_rate") instanceof Number rate ? rate.doubleValue() : null
                    );
                })
                .sorted(Comparator.comparing(NetworkInterface::name))
                .toList();
    }

    static UpdateStatus toUpdateStatus(Map<String, Object> status, String currentVersion) {
        Map<String, Object> details = child(status, "status");
        Map<String, Object> newVersion = child(details, "new_version");
        return new UpdateStatus(
                currentVersion,
                text(child(details, "current_version"), "train"),
                text(newVersion, "version"),
                text(newVersion, "release_notes_url"),
                text(child(status, "error"), "reason")
        );
    }

    static String text(Map<String, Object> map, String key) {
        Object value = map.get(key);
        return value == null ? null : value.toString();
    }

    static long whole(Map<String, Object> map, String key) {
        return map.get(key) instanceof Number number ? number.longValue() : 0;
    }

    static double decimal(Map<String, Object> map, String key) {
        return map.get(key) instanceof Number number ? number.doubleValue() : 0;
    }

    static boolean flag(Map<String, Object> map, String key) {
        return Boolean.TRUE.equals(map.get(key));
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> child(Map<String, Object> map, String key) {
        return map.get(key) instanceof Map<?, ?> value ? (Map<String, Object>) value : Map.of();
    }

    /** ZFS properties arrive as an object holding the parsed number next to the raw text. */
    private static long parsedWhole(Map<String, Object> map, String key) {
        return whole(child(map, key), "parsed");
    }

    private static int wholeFromText(Object value) {
        try {
            return value == null ? 0 : (int) Double.parseDouble(value.toString());
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** Dates arrive as an object holding milliseconds since 1970. */
    static Long epochSeconds(Object value) {
        return value instanceof Map<?, ?> date && date.get("$date") instanceof Number millis ? millis.longValue() / 1000 : null;
    }
}
