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
        temperatures(report).forEach((sensor, celsius) -> {
            if (celsius >= TEMPERATURE_WARNING) {
                found.add(new Found("warning", host + " is hot: " + sensor + " at " + Math.round(celsius) + " °C", null, "temperature/" + sensor));
            }
        });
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
