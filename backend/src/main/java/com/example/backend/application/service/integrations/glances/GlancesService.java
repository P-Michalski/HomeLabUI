package com.example.backend.application.service.integrations.glances;

import com.example.backend.application.dto.integrations.glances.GlancesDtos.Container;
import com.example.backend.application.dto.integrations.glances.GlancesDtos.FileSystem;
import com.example.backend.application.dto.integrations.glances.GlancesDtos.NetworkInterface;
import com.example.backend.application.dto.integrations.glances.GlancesDtos.Overview;
import com.example.backend.application.dto.integrations.glances.GlancesDtos.Process;
import com.example.backend.application.dto.integrations.glances.GlancesDtos.Sensor;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class GlancesService {
    private static final String SERVICE_NAME = "Glances";
    private static final String API = "/api/4";
    private static final int TOP_PROCESSES = 15;
    private static final Pattern UPTIME = Pattern.compile("(?:(\\d+) days?, )?(\\d+):(\\d+):(\\d+)");

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path);
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path);
    }

    /** Numbers recorded every few minutes for the history widget. */
    public Map<String, Double> collectMetrics(Integration integration) {
        return Map.of("cpu", decimal(object(integration, "/cpu"), "total"), "memory", decimal(object(integration, "/mem"), "percent"));
    }

    public void testConnection(Integration integration) {
        object(integration, "/status");
    }

    public Overview getOverview(Integration integration) {
        String uptime = ApiResponses.guarded(SERVICE_NAME, () ->
                httpClients.getRestClientBuilder(integration).build().get().uri(API + "/uptime").retrieve().body(String.class));
        Map<String, Object> system = object(integration, "/system");
        Map<String, Object> memory = object(integration, "/mem");
        Map<String, Object> load = object(integration, "/load");
        return new Overview(
                text(system, "hostname"),
                text(system, "hr_name"),
                text(object(integration, "/status"), "version"),
                decimal(object(integration, "/cpu"), "total"),
                decimal(memory, "percent"),
                whole(memory, "used"),
                whole(memory, "total"),
                decimal(load, "min1"),
                whole(load, "cpucore"),
                parseUptime(uptime)
        );
    }

    public List<FileSystem> getFileSystems(Integration integration) {
        return toFileSystems(list(integration, "/fs"));
    }

    public List<NetworkInterface> getNetwork(Integration integration) {
        return toNetwork(list(integration, "/network"));
    }

    public List<Container> getContainers(Integration integration) {
        return toContainers(list(integration, "/containers"));
    }

    public List<Process> getProcesses(Integration integration) {
        return toProcesses(list(integration, "/processlist"));
    }

    public List<Sensor> getSensors(Integration integration) {
        return list(integration, "/sensors").stream()
                .map(sensor -> new Sensor(text(sensor, "label"), text(sensor, "type"), decimal(sensor, "value"), text(sensor, "unit")))
                .toList();
    }

    /** Glances reports uptime as text such as "3 days, 5:44:09". */
    static Long parseUptime(String uptime) {
        Matcher match = uptime == null ? null : UPTIME.matcher(uptime);
        if (match == null || !match.find()) {
            return null;
        }
        long days = match.group(1) == null ? 0 : Long.parseLong(match.group(1));
        return days * 86_400 + Long.parseLong(match.group(2)) * 3600 + Long.parseLong(match.group(3)) * 60 + Long.parseLong(match.group(4));
    }

    /** A device mounted in several places, as bind mounts are in containers, is listed once under its shortest path. */
    static List<FileSystem> toFileSystems(List<Map<String, Object>> fileSystems) {
        return fileSystems.stream()
                .map(fs -> new FileSystem(text(fs, "mnt_point"), text(fs, "device_name"), text(fs, "fs_type"), whole(fs, "used"), whole(fs, "size"), decimal(fs, "percent")))
                .collect(Collectors.toMap(FileSystem::device, fs -> fs, (a, b) -> a.mount().length() <= b.mount().length() ? a : b, LinkedHashMap::new))
                .values().stream()
                .sorted(Comparator.comparingDouble(FileSystem::percent).reversed())
                .toList();
    }

    /** The loopback and the per-container virtual interfaces only add noise. */
    static List<NetworkInterface> toNetwork(List<Map<String, Object>> interfaces) {
        return interfaces.stream()
                .filter(network -> {
                    String name = String.valueOf(text(network, "interface_name"));
                    return !name.equals("lo") && !name.startsWith("veth");
                })
                .map(network -> new NetworkInterface(text(network, "interface_name"), decimal(network, "bytes_recv_rate_per_sec"), decimal(network, "bytes_sent_rate_per_sec")))
                .toList();
    }

    static List<Container> toContainers(List<Map<String, Object>> containers) {
        return containers.stream()
                .map(container -> new Container(
                        text(container, "name"),
                        container.get("image") instanceof List<?> images && !images.isEmpty() ? String.valueOf(images.get(0)) : null,
                        text(container, "status"),
                        container.get("cpu_percent") instanceof Number cpu ? cpu.doubleValue() : null,
                        container.get("memory_usage") instanceof Number memory ? memory.longValue() : null,
                        text(container, "uptime")
                ))
                .sorted(Comparator.comparing(Container::name))
                .toList();
    }

    static List<Process> toProcesses(List<Map<String, Object>> processes) {
        return processes.stream()
                .map(process -> new Process(text(process, "name"), whole(process, "pid"), text(process, "username"), decimal(process, "cpu_percent"), decimal(process, "memory_percent")))
                .sorted(Comparator.comparingDouble(Process::cpuPercent).thenComparingDouble(Process::memoryPercent).reversed())
                .limit(TOP_PROCESSES)
                .toList();
    }
}
