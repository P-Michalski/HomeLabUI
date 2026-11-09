package com.example.backend.application.service.integrations.netdata;

import com.example.backend.application.dto.integrations.netdata.NetdataDtos.Alarm;
import com.example.backend.application.dto.integrations.netdata.NetdataDtos.DiskSpace;
import com.example.backend.application.dto.integrations.netdata.NetdataDtos.Overview;
import com.example.backend.application.dto.integrations.netdata.NetdataDtos.Throughput;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class NetdataServiceTest {

    @Test
    void readsTheNewestRowAndDropsItsTime() {
        Map<String, Double> values = NetdataService.toLatest(Map.of("labels", List.of("time", "user", "system"), "data", List.of(List.of(100, 1.5, -2.5))));

        assertEquals(1.5, values.get("user"));
        assertEquals(2.5, values.get("system"));
        assertEquals(2, values.size());
    }

    @Test
    void emptyChartGivesNoValues() {
        assertTrue(NetdataService.toLatest(Map.of("labels", List.of("time"), "data", List.of())).isEmpty());
    }

    @Test
    void overviewAddsUpCpuAndComputesMemory() {
        Overview overview = NetdataService.toOverview(Map.of("version", "v2", "cores_total", "8", "mirrored_hosts", List.of("nas"), "alarms", Map.of("warning", 1, "critical", 2)),
                Map.of("user", 10.0, "system", 5.0), Map.of("used", 25.0, "free", 75.0), Map.of("load1", 0.5), Map.of("uptime", 99.6));

        assertEquals("nas", overview.host());
        assertEquals(15, overview.cpuPercent());
        assertEquals(25, overview.memoryPercent());
        assertEquals(100, overview.uptimeSeconds());
        assertEquals(8, overview.cores());
        assertEquals(2, overview.critical());
    }

    @Test
    void criticalAlarmsComeFirst() {
        List<Alarm> alarms = NetdataService.toAlarms(Map.of(
                "a", Map.of("name", "a", "status", "WARNING"),
                "b", Map.of("name", "b", "status", "CRITICAL", "info", "Bad")));

        assertEquals("b", alarms.get(0).name());
        assertEquals("Bad", alarms.get(0).info());
    }

    @Test
    void throughputConvertsToBytes() {
        Throughput throughput = NetdataService.toThroughput(Map.of("received", 8.0), Map.of("writes", 2.0));

        assertEquals(1000, throughput.networkReceive());
        assertEquals(2048, throughput.diskWrite());
    }

    @Test
    void diskTotalLeavesOutReservedSpace() {
        DiskSpace disk = NetdataService.toDiskSpace("/", Map.of("used", 10.0, "avail", 30.0, "reserved for root", 5.0));

        assertEquals(40, disk.totalGib());
    }
}
