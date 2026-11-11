package com.example.backend.application.service.integrations.netdata;

import com.example.backend.application.dto.integrations.netdata.NetdataDtos.Alarm;
import com.example.backend.application.dto.integrations.netdata.NetdataDtos.DiskSpace;
import com.example.backend.application.dto.integrations.netdata.NetdataDtos.Overview;
import com.example.backend.application.dto.integrations.netdata.NetdataDtos.Throughput;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class NetdataService {
    private static final String SERVICE_NAME = "Netdata";
    private static final String API = "/api/v1";
    private static final String DISK_CHART_PREFIX = "disk_space.";
    private static final int MAX_DISKS = 20;
    private static final double KILOBITS_TO_BYTES = 1000.0 / 8;
    private static final double KIB = 1024;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path, variables);
    }

    private Map<String, Double> latest(Integration integration, String chart) {
        return toLatest(object(integration, "/data?chart={chart}&after=-1&points=1&format=json&options=absolute", chart));
    }

    /** Numbers recorded every few minutes for the history widget. */
    public Map<String, Double> collectMetrics(Integration integration) {
        Map<String, Double> ram = latest(integration, "system.ram");
        double total = total(ram);
        return Map.of("cpu", total(latest(integration, "system.cpu")), "memory", total > 0 ? ram.getOrDefault("used", 0.0) / total * 100 : 0);
    }

    public void testConnection(Integration integration) {
        object(integration, "/info");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/info"), latest(integration, "system.cpu"), latest(integration, "system.ram"), latest(integration, "system.load"), latest(integration, "system.uptime"));
    }

    public List<Alarm> getAlarms(Integration integration) {
        return toAlarms(child(object(integration, "/alarms"), "alarms"));
    }

    public Throughput getThroughput(Integration integration) {
        return toThroughput(latest(integration, "system.net"), latest(integration, "system.io"));
    }

    public List<DiskSpace> getDiskSpace(Integration integration) {
        List<DiskSpace> disks = new ArrayList<>();
        child(object(integration, "/charts"), "charts").keySet().stream()
                .filter(chart -> chart.startsWith(DISK_CHART_PREFIX))
                .sorted()
                .limit(MAX_DISKS)
                .forEach(chart -> disks.add(toDiskSpace(chart.substring(DISK_CHART_PREFIX.length()), latest(integration, chart))));
        return disks;
    }

    /** Netdata returns a table of labels and rows, and the widgets only need the newest row. */
    static Map<String, Double> toLatest(Map<String, Object> data) {
        Map<String, Double> values = new HashMap<>();
        if (data.get("labels") instanceof List<?> labels && data.get("data") instanceof List<?> rows && !rows.isEmpty() && rows.get(0) instanceof List<?> row) {
            for (int i = 1; i < labels.size() && i < row.size(); i++) {
                if (row.get(i) instanceof Number value) {
                    values.put(String.valueOf(labels.get(i)), Math.abs(value.doubleValue()));
                }
            }
        }
        return values;
    }

    private static double total(Map<String, Double> values) {
        return values.values().stream().mapToDouble(Double::doubleValue).sum();
    }

    static Overview toOverview(Map<String, Object> info, Map<String, Double> cpu, Map<String, Double> ram, Map<String, Double> load, Map<String, Double> uptime) {
        double memoryTotal = total(ram);
        double memoryUsed = ram.getOrDefault("used", 0.0);
        Map<String, Object> alarms = child(info, "alarms");
        return new Overview(
                info.get("mirrored_hosts") instanceof List<?> hosts && !hosts.isEmpty() ? String.valueOf(hosts.get(0)) : null,
                text(info, "version"),
                total(cpu),
                memoryTotal > 0 ? memoryUsed / memoryTotal * 100 : 0,
                memoryUsed,
                memoryTotal,
                load.getOrDefault("load1", 0.0),
                parseCount(text(info, "cores_total")),
                Math.round(uptime.getOrDefault("uptime", 0.0)),
                whole(alarms, "warning"),
                whole(alarms, "critical")
        );
    }

    private static long parseCount(String value) {
        try {
            return value == null ? 0 : Long.parseLong(value);
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    /** Critical alarms come first. */
    @SuppressWarnings("unchecked")
    static List<Alarm> toAlarms(Map<String, Object> alarms) {
        return alarms.values().stream()
                .map(alarm -> (Map<String, Object>) alarm)
                .map(alarm -> new Alarm(text(alarm, "name"), text(alarm, "chart"), text(alarm, "status"), text(alarm, "value_string"),
                        alarm.get("summary") != null ? text(alarm, "summary") : text(alarm, "info"),
                        alarm.get("last_status_change") instanceof Number since ? since.longValue() : null))
                .sorted(Comparator.comparing((Alarm alarm) -> !"CRITICAL".equals(alarm.status())).thenComparing(Alarm::name))
                .toList();
    }

    /** Netdata reports network traffic in kilobits and disk traffic in KiB per second. */
    static Throughput toThroughput(Map<String, Double> network, Map<String, Double> disk) {
        return new Throughput(
                network.getOrDefault("received", 0.0) * KILOBITS_TO_BYTES,
                network.getOrDefault("sent", 0.0) * KILOBITS_TO_BYTES,
                disk.getOrDefault("reads", 0.0) * KIB,
                disk.getOrDefault("writes", 0.0) * KIB
        );
    }

    /** The space reserved for root is part of the disk but not of what can be used. */
    static DiskSpace toDiskSpace(String mount, Map<String, Double> space) {
        double used = space.getOrDefault("used", 0.0);
        return new DiskSpace(mount, used, used + space.getOrDefault("avail", 0.0));
    }
}
