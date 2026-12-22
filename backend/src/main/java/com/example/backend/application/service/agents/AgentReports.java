package com.example.backend.application.service.agents;

import com.example.backend.application.service.problems.ProblemSources.Found;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads an agent's report (the JSON the agent sent, as maps and lists) into what the widgets show, the problems it
 * shows and the numbers kept for the history chart. Pure functions, so they are easy to test.
 */
public final class AgentReports {
    private AgentReports() {
    }

    static final double DISK_WARNING = 90;
    static final double DISK_BAD = 95;
    static final double MEMORY_WARNING = 95;
    static final double TEMPERATURE_WARNING = 85;
    /** ZFS slows down as a pool fills up; 80% is the usual advice. */
    static final long POOL_WARNING = 80;
    static final long POOL_BAD = 90;
    /** Proxmox scrubs every pool once a month; a scrub older than this was missed. */
    static final long SCRUB_DAYS = 35;
    static final long NVME_WORN = 90;
    private static final Pattern EXIT_CODE = Pattern.compile("Exited \\((\\d+)\\)");

    public record Overview(String hostname, String os, String kernel, String arch, String virtualization, String version,
                           long uptimeSeconds, String cpuModel, int cores, Double cpuPercent, List<Double> load,
                           long memoryTotal, long memoryUsed, long swapTotal, long swapUsed, Double diskPercent,
                           Double temperature, Integer updates, Integer securityUpdates, boolean rebootRequired,
                           int failedServices, Integer containersRunning, Integer containers) {
    }

    public record DiskInfo(String mount, String device, String fs, long total, long used, double percent) {
    }

    public record InterfaceInfo(String name, List<String> addresses, long rxBytes, long txBytes, Double rxRate, Double txRate) {
    }

    /** A container, and whether this host lets HomeLabUI start, stop and restart it. */
    public record ContainerInfo(String id, String name, String image, String state, String status, String health, boolean controllable) {
    }

    /** A systemd unit: failed ones, and the ones the host allows controlling, with whether that is allowed. */
    public record ServiceInfo(String name, String state, boolean failed, boolean controllable) {
    }

    public record UpdatesInfo(Integer count, Integer security, Long checkedAt, List<String> packages, boolean rebootRequired,
                              boolean canRefresh, boolean canReboot) {
    }

    public record PoolInfo(String name, long size, long allocated, long free, long fragmentation, long capacity, String health,
                           long readErrors, long writeErrors, long checksumErrors, String dataErrors, List<String> problems,
                           String scan, Long scanEnd, boolean scanRunning) {
    }

    /** A disk's SMART health, with what is wrong with it in words ("8 reallocated sectors"). */
    public record DiskHealth(String device, String model, String serial, String protocol, Boolean passed, Integer temperature,
                             Long powerOnHours, Long percentUsed, String status, List<String> issues) {
    }

    public record ClusterNodeInfo(String name, boolean online) {
    }

    public record ProxmoxInfo(String version, String kernel, List<ServiceInfo> services, String cluster, Boolean quorate,
                              List<ClusterNodeInfo> nodes) {
    }

    public static List<PoolInfo> pools(Map<String, Object> report) {
        return list(report.get("pools")).stream().map(pool -> new PoolInfo(text(pool, "name"), number(pool, "size"), number(pool, "allocated"),
                number(pool, "free"), number(pool, "fragmentation"), number(pool, "capacity"), text(pool, "health"), number(pool, "readErrors"),
                number(pool, "writeErrors"), number(pool, "checksumErrors"), text(pool, "dataErrors"), strings(pool.get("problems")),
                text(pool, "scan"), pool.get("scanEnd") instanceof Number end ? end.longValue() : null, Boolean.TRUE.equals(pool.get("scanRunning")))).toList();
    }

    public static List<DiskHealth> diskHealth(Map<String, Object> report) {
        return list(report.get("smart")).stream().map(disk -> {
            List<String> issues = new ArrayList<>();
            boolean bad = Boolean.FALSE.equals(disk.get("passed")) || number(disk, "criticalWarning") != 0;
            if (Boolean.FALSE.equals(disk.get("passed"))) issues.add("fails its SMART self-check");
            if (number(disk, "criticalWarning") != 0) issues.add("reports a critical warning");
            if (number(disk, "reallocated") > 0) issues.add(number(disk, "reallocated") + " reallocated sectors");
            if (number(disk, "pending") > 0) issues.add(number(disk, "pending") + " pending sectors");
            if (number(disk, "uncorrectable") > 0) issues.add(number(disk, "uncorrectable") + " uncorrectable errors");
            if (number(disk, "mediaErrors") > 0) issues.add(number(disk, "mediaErrors") + " media errors");
            Long used = disk.get("percentUsed") instanceof Number value ? value.longValue() : null;
            if (used != null && used >= NVME_WORN) issues.add(used + "% of its rated life used");
            String status = bad ? "bad" : issues.isEmpty() ? "good" : "warning";
            return new DiskHealth(text(disk, "device"), text(disk, "model"), text(disk, "serial"), text(disk, "protocol"),
                    disk.get("passed") instanceof Boolean passed ? passed : null,
                    disk.get("temperature") instanceof Number value ? value.intValue() : null,
                    disk.get("powerOnHours") instanceof Number value ? value.longValue() : null, used, status, issues);
        }).toList();
    }

    /** The Proxmox VE node, or null when the host is not one. */
    public static ProxmoxInfo proxmox(Map<String, Object> report) {
        if (!(report.get("proxmox") instanceof Map<?, ?>)) return null;
        Map<String, Object> node = map(report.get("proxmox"));
        Map<String, Object> cluster = node.get("cluster") == null ? null : map(node.get("cluster"));
        return new ProxmoxInfo(text(node, "version"), text(node, "kernel"),
                list(node.get("services")).stream().map(service -> new ServiceInfo(text(service, "name"), text(service, "state"),
                        !"active".equals(text(service, "state")), false)).toList(),
                cluster == null ? null : text(cluster, "name"), cluster == null ? null : Boolean.TRUE.equals(cluster.get("quorate")),
                cluster == null ? List.of() : list(cluster.get("nodes")).stream()
                        .map(item -> new ClusterNodeInfo(text(item, "name"), Boolean.TRUE.equals(item.get("online")))).toList());
    }

    public record DeviceInfo(String name, long size, String model, String serial, boolean rotational, String transport) {
    }

    public record NicInfo(String name, String mac, long speedMbs) {
    }

    /** What the host is made of, without the package list itself (only its size). */
    public record InventoryInfo(String vendor, String product, String board, String bios, String biosDate, String cpu, long cores,
                                long memory, String system, String kernel, String arch, String virtualization, List<DeviceInfo> disks,
                                List<NicInfo> interfaces, int packages, String packageManager, Long collectedAt) {
    }

    /** Null until the agent sent its first inventory. */
    public static InventoryInfo inventory(Map<String, Object> inventory, java.time.Instant at) {
        if (inventory == null) return null;
        Map<String, Object> hardware = map(inventory.get("hardware"));
        Map<String, Object> system = map(inventory.get("system"));
        return new InventoryInfo(text(hardware, "vendor"), text(hardware, "product"), text(hardware, "board"), text(hardware, "bios"),
                text(hardware, "biosDate"), text(hardware, "cpu"), number(hardware, "cores"), number(hardware, "memoryBytes"),
                text(system, "name"), text(system, "kernel"), text(system, "arch"), text(system, "virtualization"),
                list(inventory.get("disks")).stream().map(disk -> new DeviceInfo(text(disk, "name"), number(disk, "size"), text(disk, "model"),
                        text(disk, "serial"), Boolean.TRUE.equals(disk.get("rotational")), text(disk, "transport"))).toList(),
                list(inventory.get("interfaces")).stream().map(nic -> new NicInfo(text(nic, "name"), text(nic, "mac"), number(nic, "speedMbs"))).toList(),
                inventory.get("packages") instanceof List<?> packages ? packages.size() : 0, text(inventory, "packageManager"),
                at == null ? null : at.getEpochSecond());
    }

    /**
     * One problem for the host's vulnerable packages that have a fix: an error when one of them is critical (CVSS 9+),
     * a warning otherwise. Vulnerabilities without a fix are counted in the widget, not raised: nothing can be done yet.
     */
    public static List<Found> vulnerabilityProblems(Map<String, Object> scan, String host) {
        if (scan == null || !Boolean.TRUE.equals(scan.get("supported"))) return List.of();
        List<Map<String, Object>> packages = list(scan.get("packages"));
        if (packages.isEmpty()) return List.of();
        long critical = number(scan, "critical");
        String detail = packages.stream().limit(3).map(pkg -> {
            Map<String, Object> worst = list(pkg.get("findings")).stream().findFirst().orElse(Map.of());
            Double score = decimal(worst, "score");
            return text(pkg, "source") + " " + Objects.requireNonNullElse(text(worst, "cve"), "") + (score == null ? "" : " (" + score + ")");
        }).collect(java.util.stream.Collectors.joining(", "));
        return List.of(new Found(critical > 0 ? "bad" : "warning",
                packages.size() + (packages.size() == 1 ? " package" : " packages") + " on " + host + " with fixed vulnerabilities to install",
                detail, "vulnerabilities"));
    }

    public static Overview overview(Map<String, Object> report) {
        Map<String, Object> cpu = map(report.get("cpu"));
        Map<String, Object> memory = map(report.get("memory"));
        Map<String, Object> updates = report.get("updates") == null ? null : map(report.get("updates"));
        List<Map<String, Object>> containers = report.get("containers") == null ? null : list(report.get("containers"));
        return new Overview(text(report, "hostname"), text(report, "os"), text(report, "kernel"), text(report, "arch"),
                text(report, "virtualization"), text(report, "version"), number(report, "uptimeSeconds"),
                text(cpu, "model"), (int) number(cpu, "cores"), decimal(cpu, "usagePercent"),
                cpu.get("load") instanceof List<?> load ? load.stream().map(AgentReports::toDouble).toList() : List.of(),
                number(memory, "total"), number(memory, "used"), number(memory, "swapTotal"), number(memory, "swapUsed"),
                disks(report).stream().map(DiskInfo::percent).max(Double::compare).orElse(null),
                temperatures(report).values().stream().max(Double::compare).orElse(null),
                updates == null ? null : (int) number(updates, "count"), updates == null ? null : (int) number(updates, "security"),
                Boolean.TRUE.equals(report.get("rebootRequired")), failedServices(report).size(),
                containers == null ? null : (int) containers.stream().filter(c -> "running".equals(text(c, "state"))).count(),
                containers == null ? null : containers.size());
    }

    public static List<DiskInfo> disks(Map<String, Object> report) {
        return list(report.get("disks")).stream()
                .map(disk -> {
                    long total = number(disk, "total");
                    long used = number(disk, "used");
                    return new DiskInfo(text(disk, "mount"), text(disk, "device"), text(disk, "fs"), total, used, percent(used, total));
                })
                .filter(disk -> disk.total() > 0)
                .sorted(Comparator.comparingDouble(DiskInfo::percent).reversed())
                .toList();
    }

    public static List<InterfaceInfo> network(Map<String, Object> report) {
        return list(report.get("network")).stream()
                .map(item -> new InterfaceInfo(text(item, "name"), strings(item.get("addresses")), number(item, "rxBytes"), number(item, "txBytes"),
                        decimal(item, "rxRate"), decimal(item, "txRate")))
                .toList();
    }

    public static List<ContainerInfo> containers(Map<String, Object> report, List<String> allowed) {
        return list(report.get("containers")).stream()
                .map(c -> new ContainerInfo(text(c, "id"), text(c, "name"), text(c, "image"), text(c, "state"), text(c, "status"),
                        text(c, "health"), permits(allowed, "container.restart", text(c, "name"))))
                // Problems first: unhealthy, then stopped, then running.
                .sorted(Comparator.comparingInt((ContainerInfo c) -> "unhealthy".equals(c.health()) ? 0 : "running".equals(c.state()) ? 2 : 1)
                        .thenComparing(ContainerInfo::name, Comparator.nullsLast(String::compareTo)))
                .toList();
    }

    public static List<ServiceInfo> services(Map<String, Object> report, List<String> allowed) {
        Map<String, ServiceInfo> services = new LinkedHashMap<>();
        for (String unit : failedServices(report)) {
            services.put(unit, new ServiceInfo(unit, "failed", true, permits(allowed, "service.restart", unit)));
        }
        for (Map<String, Object> service : list(report.get("services"))) {
            String name = text(service, "name");
            if (name == null) continue;
            String unit = name.contains(".") ? name : name + ".service";
            services.putIfAbsent(unit, new ServiceInfo(unit, text(service, "state"), "failed".equals(text(service, "state")),
                    permits(allowed, "service.restart", unit)));
        }
        return List.copyOf(services.values());
    }

    public static UpdatesInfo updates(Map<String, Object> report, List<String> allowed) {
        Map<String, Object> updates = report.get("updates") == null ? null : map(report.get("updates"));
        return new UpdatesInfo(updates == null ? null : (int) number(updates, "count"), updates == null ? null : (int) number(updates, "security"),
                updates == null ? null : number(updates, "checkedAt"), updates == null ? List.of() : strings(updates.get("packages")),
                Boolean.TRUE.equals(report.get("rebootRequired")), permits(allowed, "updates.refresh", null), permits(allowed, "reboot", null));
    }

    /** What needs attention on the host. The agent being offline is found elsewhere: by the report's age. */
    public static List<Found> problems(Map<String, Object> report) {
        String host = Objects.requireNonNullElse(text(report, "hostname"), "the host");
        List<Found> found = new ArrayList<>();
        for (DiskInfo disk : disks(report)) {
            if (disk.percent() >= DISK_WARNING) {
                found.add(new Found(disk.percent() >= DISK_BAD ? "bad" : "warning", "Disk " + disk.mount() + " on " + host + " is " + Math.round(disk.percent()) + "% full",
                        formatBytes(disk.total() - disk.used()) + " free", "disk/" + disk.mount()));
            }
        }
        Map<String, Object> memory = map(report.get("memory"));
        double memoryPercent = percent(number(memory, "used"), number(memory, "total"));
        if (memoryPercent >= MEMORY_WARNING) {
            found.add(new Found("warning", "Memory on " + host + " is " + Math.round(memoryPercent) + "% used", null, "memory"));
        }
        for (String unit : failedServices(report)) {
            found.add(new Found("bad", "Service " + unit + " failed on " + host, null, "service/" + unit));
        }
        for (Map<String, Object> container : list(report.get("containers"))) {
            String name = text(container, "name");
            if ("unhealthy".equals(text(container, "health"))) {
                found.add(new Found("bad", "Container " + name + " on " + host + " is unhealthy", text(container, "status"), "container/" + name));
                continue;
            }
            Matcher exit = EXIT_CODE.matcher(Objects.requireNonNullElse(text(container, "status"), ""));
            // A container that ended by itself with code 0 finished its job; any other code is a crash.
            if ("exited".equals(text(container, "state")) && exit.find() && !"0".equals(exit.group(1))) {
                found.add(new Found("warning", "Container " + name + " on " + host + " stopped with exit code " + exit.group(1), text(container, "status"), "container/" + name));
            }
        }
        if (Boolean.TRUE.equals(report.get("rebootRequired"))) {
            found.add(new Found("warning", host + " needs a reboot to finish updates", null, "reboot"));
        }
        if (report.get("updates") != null) {
            long security = number(map(report.get("updates")), "security");
            if (security > 0) {
                found.add(new Found("warning", security + " security " + (security == 1 ? "update" : "updates") + " waiting on " + host, null, "security-updates"));
            }
        }
        found.addAll(storageProblems(report, host));
        temperatures(report).forEach((sensor, celsius) -> {
            if (celsius >= TEMPERATURE_WARNING) {
                found.add(new Found("warning", host + " is hot: " + sensor + " at " + Math.round(celsius) + " °C", null, "temperature/" + sensor));
            }
        });
        return found;
    }

    /** ZFS pools, physical disks and the Proxmox node: what needs attention. */
    static List<Found> storageProblems(Map<String, Object> report, String host) {
        List<Found> found = new ArrayList<>();
        long now = java.time.Instant.now().getEpochSecond();
        for (PoolInfo pool : pools(report)) {
            String name = "ZFS pool " + pool.name() + " on " + host;
            if (pool.health() != null && !"ONLINE".equals(pool.health())) {
                found.add(new Found("bad", name + " is " + pool.health(), String.join("; ", pool.problems()), "pool/" + pool.name()));
            } else if (pool.readErrors() + pool.writeErrors() + pool.checksumErrors() > 0) {
                found.add(new Found("warning", name + " has device errors", pool.readErrors() + " read, " + pool.writeErrors() + " write, "
                        + pool.checksumErrors() + " checksum", "pool/" + pool.name()));
            }
            if (pool.dataErrors() != null && !pool.dataErrors().startsWith("No known data errors")) {
                found.add(new Found("bad", name + " has data errors", pool.dataErrors(), "pool-data/" + pool.name()));
            }
            if (pool.capacity() >= POOL_WARNING) {
                found.add(new Found(pool.capacity() >= POOL_BAD ? "bad" : "warning", name + " is " + pool.capacity() + "% full",
                        formatBytes(pool.free()) + " free", "pool-full/" + pool.name()));
            }
            if ("scrub".equals(pool.scan()) && !pool.scanRunning() && pool.scanEnd() != null && now - pool.scanEnd() > SCRUB_DAYS * 86_400) {
                found.add(new Found("warning", "Last scrub of " + name + " was " + (now - pool.scanEnd()) / 86_400 + " days ago", null,
                        "pool-scrub/" + pool.name()));
            }
        }
        for (DiskHealth disk : diskHealth(report)) {
            if (!disk.issues().isEmpty()) {
                found.add(new Found(disk.status(), "Disk " + disk.device() + (disk.model() == null ? "" : " (" + disk.model() + ")") + " on " + host
                        + " " + String.join(", ", disk.issues()), disk.serial() == null ? null : "Serial " + disk.serial(), "smart/" + disk.device()));
            }
        }
        ProxmoxInfo node = proxmox(report);
        if (node != null) {
            for (ServiceInfo service : node.services()) {
                if (service.failed()) {
                    found.add(new Found("bad", "Proxmox service " + service.name() + " is " + service.state() + " on " + host, null, "pve/" + service.name()));
                }
            }
            if (Boolean.FALSE.equals(node.quorate())) {
                found.add(new Found("bad", "Cluster " + node.cluster() + " has no quorum, seen from " + host, null, "pve-quorum"));
            }
            for (ClusterNodeInfo other : node.nodes()) {
                if (!other.online()) {
                    found.add(new Found("warning", "Node " + other.name() + " of cluster " + node.cluster() + " is offline, seen from " + host, null,
                            "pve-node/" + other.name()));
                }
            }
        }
        return found;
    }

    /** CPU, memory and the fullest disk in percent, for the history chart. */
    public static Map<String, Double> metrics(Map<String, Object> report) {
        Map<String, Double> metrics = new LinkedHashMap<>();
        Double cpu = decimal(map(report.get("cpu")), "usagePercent");
        if (cpu != null) metrics.put("cpu", cpu);
        Map<String, Object> memory = map(report.get("memory"));
        if (number(memory, "total") > 0) metrics.put("memory", round(percent(number(memory, "used"), number(memory, "total"))));
        disks(report).stream().findFirst().ifPresent(disk -> metrics.put("disk", round(disk.percent())));
        return metrics;
    }

    /**
     * Whether an action is allowed by the list the agent reported, by the same rules the agent applies; the agent
     * checks again before it runs anything.
     */
    public static boolean permits(List<String> allowed, String action, String target) {
        if (allowed == null) return false;
        if ("reboot".equals(action)) return allowed.contains("reboot");
        if ("updates.refresh".equals(action)) return allowed.contains("updates.refresh");
        if ("agent.update".equals(action)) return allowed.contains("agent.update");
        if (target == null) return false;
        String kind = action.startsWith("service.") ? "service:" : action.startsWith("container.") ? "container:" : null;
        if (kind == null) return false;
        String name = kind.equals("service:") ? target.replaceFirst("\\.service$", "") : target;
        return allowed.stream().anyMatch(entry -> entry.equals(kind + "*")
                || (entry.startsWith(kind) && entry.substring(kind.length()).replaceFirst("\\.service$", "").equals(name)));
    }

    static List<String> failedServices(Map<String, Object> report) {
        return strings(report.get("failedServices"));
    }

    private static Map<String, Double> temperatures(Map<String, Object> report) {
        Map<String, Double> result = new LinkedHashMap<>();
        for (Map<String, Object> sensor : list(report.get("temperatures"))) {
            Double celsius = decimal(sensor, "celsius");
            if (celsius != null) result.merge(Objects.requireNonNullElse(text(sensor, "name"), "sensor"), celsius, Math::max);
        }
        return result;
    }

    private static double percent(long used, long total) {
        return total > 0 ? Math.min(100.0, used * 100.0 / total) : 0;
    }

    private static double round(double value) {
        return Math.round(value * 10) / 10.0;
    }

    static String formatBytes(long bytes) {
        String[] units = {"B", "KB", "MB", "GB", "TB", "PB"};
        double value = bytes;
        int unit = 0;
        while (value >= 1024 && unit < units.length - 1) {
            value /= 1024;
            unit++;
        }
        return (value >= 10 || unit == 0 ? String.valueOf(Math.round(value)) : String.format(Locale.ROOT, "%.1f", value)) + " " + units[unit];
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> map(Object value) {
        return value instanceof Map<?, ?> map ? (Map<String, Object>) map : Map.of();
    }

    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> list(Object value) {
        if (!(value instanceof List<?> items)) return List.of();
        return items.stream().filter(Map.class::isInstance).map(item -> (Map<String, Object>) item).toList();
    }

    static List<String> strings(Object value) {
        return value instanceof List<?> items ? items.stream().filter(Objects::nonNull).map(String::valueOf).toList() : List.of();
    }

    static String text(Map<String, Object> map, String key) {
        Object value = map.get(key);
        return value == null || String.valueOf(value).isBlank() ? null : String.valueOf(value);
    }

    static long number(Map<String, Object> map, String key) {
        return map.get(key) instanceof Number number ? number.longValue() : 0;
    }

    static Double decimal(Map<String, Object> map, String key) {
        return map.get(key) instanceof Number number ? number.doubleValue() : null;
    }

    private static Double toDouble(Object value) {
        return value instanceof Number number ? number.doubleValue() : 0.0;
    }
}
