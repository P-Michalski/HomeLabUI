package com.example.backend.application.service.integrations.truenas;

import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Alert;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Dataset;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.DiskHealth;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Device;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.History;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.LiveStats;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.NetworkInterface;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.Pool;
import com.example.backend.application.dto.integrations.truenas.TrueNasDtos.ProtectionTask;
import org.junit.jupiter.api.Test;

import java.net.URI;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TrueNasServiceTest {

    private static Map<String, Object> device(String device, String status, int readErrors) {
        return Map.of("type", "DISK", "status", status, "device", device, "children", List.of(),
                "stats", Map.of("read_errors", readErrors, "write_errors", 0, "checksum_errors", 0));
    }

    private static Map<String, Object> mirrorPool() {
        Map<String, Object> mirror = Map.of("type", "MIRROR", "status", "DEGRADED", "children", List.of(device("sda1", "ONLINE", 0), device("sdb1", "FAULTED", 3)));
        return Map.of("name", "tank", "status", "DEGRADED", "healthy", false, "size", 100, "allocated", 40, "free", 60, "fragmentation", "12",
                "scan", Map.of("function", "SCRUB", "state", "FINISHED", "end_time", Map.of("$date", 5000L), "errors", 0, "percentage", 100.0),
                "topology", Map.of("data", List.of(mirror), "log", List.of(), "cache", List.of()));
    }

    @Test
    void addressesMustBeEncrypted() {
        assertEquals(URI.create("wss://192.168.1.161/api/current"), TrueNasClient.webSocketUri("https://192.168.1.161/"));
        assertEquals(URI.create("wss://nas.lan:8443/api/current"), TrueNasClient.webSocketUri(" https://nas.lan:8443 "));
        assertEquals(URI.create("wss://nas.lan/api/current"), TrueNasClient.webSocketUri("wss://nas.lan"));
        assertThrows(IllegalStateException.class, () -> TrueNasClient.webSocketUri("http://192.168.1.161"));
        assertThrows(IllegalStateException.class, () -> TrueNasClient.webSocketUri("ws://192.168.1.161"));
        assertThrows(IllegalStateException.class, () -> TrueNasClient.webSocketUri("192.168.1.161"));
    }

    @Test
    void poolsSummariseTheirTopology() {
        Pool pool = TrueNasService.toPool(mirrorPool(), false);

        assertEquals(1, pool.vdevs());
        assertEquals(2, pool.disks());
        assertEquals(3, pool.errors());
        assertEquals(12, pool.fragmentation());
        assertEquals(5, pool.lastScan().endTime());
        assertFalse(pool.healthy());
    }

    @Test
    void poolWithoutScanHistoryIsHandled() {
        assertNull(TrueNasService.toPool(Map.of("name", "new"), false).lastScan());
    }

    @Test
    void partitionsAreMatchedToTheirDisk() {
        assertEquals("mmcblk0", TrueNasService.diskOfDevice("mmcblk0p3"));
        assertEquals("mmcblk0", TrueNasService.diskOfDevice("/dev/mmcblk0p3"));
        assertEquals("nvme0n1", TrueNasService.diskOfDevice("nvme0n1p2"));
        assertEquals("nvme0n1", TrueNasService.diskOfDevice("nvme0n1"));
        assertEquals("sda", TrueNasService.diskOfDevice("sda1"));
        assertEquals("sdab", TrueNasService.diskOfDevice("sdab"));
    }

    @Test
    void disksWithProblemsComeFirst() {
        List<DiskHealth> health = TrueNasService.toDiskHealth(
                List.of(Map.of("name", "sda", "pool", "tank"), Map.of("name", "sdb", "pool", "tank"), Map.of("name", "sdc")),
                Map.of("sda", new Device("sda1", "ONLINE", 0, 0, 0), "sdb", new Device("sdb1", "FAULTED", 3, 0, 0)),
                Map.of("sda", 35, "sdb", 41),
                Map.of("sdb", Map.of("min", 30, "max", 52, "avg", 40))
        );

        assertEquals(List.of("sdb", "sda", "sdc"), health.stream().map(DiskHealth::name).toList());
        assertEquals(52, health.get(0).weekMaxTemperature());
        assertEquals(35, health.get(1).temperature());
        assertNull(health.get(2).status());
    }

    @Test
    void historyIsReducedAndConverted() {
        List<List<Number>> cpu = List.of(List.of(1000, 10), List.of(1500, 30), List.of(2000, 50));
        List<List<Number>> memory = List.of(List.of(1000, 6000), List.of(2000, 4000));
        List<List<Number>> network = List.of(List.of(1000, 8, 16), List.of(2000, 8, 16));

        History history = TrueNasService.toHistory(List.of(
                Map.of("name", "cpu", "start", 1000, "end", 2000, "data", cpu),
                Map.of("name", "memory", "start", 1000, "end", 2000, "data", memory),
                Map.of("name", "interface", "identifier", "a", "start", 1000, "end", 2000, "data", network),
                Map.of("name", "interface", "identifier", "b", "start", 1000, "end", 2000, "data", network)
        ), 10_000);

        assertEquals(120, history.times().size());
        assertEquals(10, history.cpu().get(0));
        assertEquals(50, history.cpu().get(119));
        assertEquals(4000, history.memoryUsed().get(0));
        assertEquals(2000, history.networkIn().get(0));
        assertEquals(4000, history.networkOut().get(0));
        assertTrue(history.temperature().isEmpty());
    }

    @Test
    void historyPeriodDefaultsToAnHour() {
        assertEquals("HOUR", TrueNasService.historyUnit(null));
        assertEquals("HOUR", TrueNasService.historyUnit("forever"));
        assertEquals("WEEK", TrueNasService.historyUnit("week"));
    }

    @Test
    void liveStatsAddUpInterfaces() {
        LiveStats live = TrueNasService.toLiveStats(Map.of(
                "cpu", Map.of("cpu", Map.of("usage", 12, "temp", 38)),
                "memory", Map.of("physical_memory_total", 100, "physical_memory_available", 40, "arc_size", 20),
                "disks", Map.of("read_bytes", 5, "write_bytes", 6),
                "interfaces", Map.of("a", Map.of("received_bytes_rate", 1, "sent_bytes_rate", 2), "b", Map.of("received_bytes_rate", 3, "sent_bytes_rate", 4))
        ));

        assertEquals(38, live.cpuTemperature());
        assertEquals(4, live.networkInRate());
        assertEquals(6, live.networkOutRate());
    }

    @Test
    void virtualMachinesWithoutSensorsHaveNoTemperature() {
        assertNull(TrueNasService.toLiveStats(Map.of("cpu", Map.of("cpu", Map.of("usage", 1)))).cpuTemperature());
    }

    @Test
    void internalDatasetsAreHidden() {
        List<Dataset> datasets = TrueNasService.toDatasets(List.of(
                Map.of("name", "tank/.system/cores", "pool", "tank"),
                Map.of("name", "tank/media", "pool", "tank", "type", "FILESYSTEM",
                        "used", Map.of("parsed", 10), "available", Map.of("parsed", 20), "compressratio", Map.of("value", "1.5"))
        ));

        assertEquals(1, datasets.size());
        assertEquals(10, datasets.get(0).used());
        assertEquals("1.5", datasets.get(0).compressionRatio());
    }

    @Test
    void activeAlertsAreSortedBySeverity() {
        List<Alert> alerts = TrueNasService.toAlerts(List.of(
                Map.of("uuid", "info", "level", "INFO", "datetime", Map.of("$date", 9000L)),
                Map.of("uuid", "gone", "level", "CRITICAL", "dismissed", true, "datetime", Map.of("$date", 9000L)),
                Map.of("uuid", "bad", "level", "CRITICAL", "datetime", Map.of("$date", 1000L))
        ));

        assertEquals(List.of("bad", "info", "gone"), alerts.stream().map(Alert::id).toList());
    }

    @Test
    void protectionTasksComeFromEverySource() {
        List<ProtectionTask> tasks = TrueNasService.toProtectionTasks(
                List.of(Map.of("dataset", "tank", "enabled", true, "state", Map.of("state", "FINISHED"), "schedule", Map.of("minute", "0", "hour", "2"))),
                List.of(Map.of("name", "offsite", "enabled", true, "encryption_key", "secret")),
                List.of(Map.of("description", "cloud", "job", Map.of("state", "SUCCESS", "time_finished", Map.of("$date", 7000L)))),
                List.of(Map.of("pool_name", "tank", "enabled", true))
        );

        assertEquals(List.of("Snapshot", "Replication", "Cloud sync", "Scrub"), tasks.stream().map(ProtectionTask::kind).toList());
        assertEquals("0 2 * * *", tasks.get(0).schedule());
        assertEquals(7, tasks.get(2).lastRun());
        assertFalse(tasks.toString().contains("secret"));
    }

    @Test
    void linkLocalAddressesAreHidden() {
        List<NetworkInterface> network = TrueNasService.toNetwork(
                List.of(Map.of("name", "enp1s0", "state", Map.of("link_state", "LINK_STATE_UP", "aliases", List.of(
                        Map.of("type", "INET", "address", "192.168.1.161", "netmask", 24),
                        Map.of("type", "INET6", "address", "fe80::1", "netmask", 64))))),
                Map.of("enp1s0", Map.of("speed", 1000, "received_bytes_rate", 5))
        );

        assertTrue(network.get(0).linkUp());
        assertEquals(List.of("192.168.1.161/24"), network.get(0).addresses());
        assertEquals(1000, network.get(0).speedMbps());
    }

    @Test
    void rpcErrorsPreferTheReason() {
        assertEquals("No access", TrueNasConnection.describeError(Map.of("message", "Method call error", "data", Map.of("reason", "No access\n"))));
        assertEquals("Method does not exist", TrueNasConnection.describeError(Map.of("message", "Method does not exist")));
    }
}
