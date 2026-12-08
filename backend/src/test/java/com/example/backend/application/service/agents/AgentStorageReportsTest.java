package com.example.backend.application.service.agents;

import com.example.backend.application.service.problems.ProblemSources.Found;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** ZFS pools, SMART and the Proxmox node, as an agent on a Proxmox VE node reports them. */
class AgentStorageReportsTest {
    private static final long GB = 1024L * 1024 * 1024;

    private static Map<String, Object> node() {
        long longAgo = Instant.now().minus(Duration.ofDays(40)).getEpochSecond();
        return Map.of(
                "hostname", "olgierd",
                "pools", List.of(
                        Map.ofEntries(Map.entry("name", "rpool"), Map.entry("size", 117 * GB), Map.entry("free", 105 * GB), Map.entry("capacity", 10),
                                Map.entry("health", "DEGRADED"), Map.entry("readErrors", 42), Map.entry("writeErrors", 59), Map.entry("checksumErrors", 0),
                                Map.entry("dataErrors", "No known data errors"), Map.entry("problems", List.of("ssd-part3 DEGRADED 42 59 0 too many errors")),
                                Map.entry("scan", "scrub"), Map.entry("scanEnd", Instant.now().minus(Duration.ofDays(3)).getEpochSecond()), Map.entry("scanRunning", false)),
                        Map.ofEntries(Map.entry("name", "tank"), Map.entry("size", 1000 * GB), Map.entry("free", 150 * GB), Map.entry("capacity", 85),
                                Map.entry("health", "ONLINE"), Map.entry("readErrors", 0), Map.entry("writeErrors", 0), Map.entry("checksumErrors", 3),
                                Map.entry("dataErrors", "1 data errors, use '-v' for a list"), Map.entry("problems", List.of()),
                                Map.entry("scan", "scrub"), Map.entry("scanEnd", longAgo), Map.entry("scanRunning", false))),
                "smart", List.of(
                        Map.of("device", "/dev/sda", "model", "SSD 128GB", "serial", "X1", "passed", true, "reallocated", 8, "pending", 1),
                        Map.of("device", "/dev/nvme0", "model", "NVMe 1TB", "passed", false, "percentUsed", 93, "criticalWarning", 4),
                        Map.of("device", "/dev/sdb", "model", "HDD 4TB", "passed", true, "temperature", 35)),
                "proxmox", Map.of("version", "9.2.21", "kernel", "7.0.14-25-pve",
                        "services", List.of(Map.of("name", "pveproxy", "state", "active"), Map.of("name", "pvestatd", "state", "failed")),
                        "cluster", Map.of("name", "Test-Cluster", "quorate", false,
                                "nodes", List.of(Map.of("name", "eredin", "online", true), Map.of("name", "dettlaff", "online", false)))));
    }

    @Test
    void findsWhatIsWrongWithPoolsDisksAndTheNode() {
        List<Found> found = AgentReports.problems(node());

        assertThat(found).extracting(Found::severity, Found::title).containsExactlyInAnyOrder(
                org.assertj.core.groups.Tuple.tuple("bad", "ZFS pool rpool on olgierd is DEGRADED"),
                org.assertj.core.groups.Tuple.tuple("warning", "ZFS pool tank on olgierd has device errors"),
                org.assertj.core.groups.Tuple.tuple("bad", "ZFS pool tank on olgierd has data errors"),
                org.assertj.core.groups.Tuple.tuple("warning", "ZFS pool tank on olgierd is 85% full"),
                org.assertj.core.groups.Tuple.tuple("warning", "Last scrub of ZFS pool tank on olgierd was 40 days ago"),
                org.assertj.core.groups.Tuple.tuple("warning", "Disk /dev/sda (SSD 128GB) on olgierd 8 reallocated sectors, 1 pending sectors"),
                org.assertj.core.groups.Tuple.tuple("bad", "Disk /dev/nvme0 (NVMe 1TB) on olgierd fails its SMART self-check, reports a critical warning, 93% of its rated life used"),
                org.assertj.core.groups.Tuple.tuple("bad", "Proxmox service pvestatd is failed on olgierd"),
                org.assertj.core.groups.Tuple.tuple("bad", "Cluster Test-Cluster has no quorum, seen from olgierd"),
                org.assertj.core.groups.Tuple.tuple("warning", "Node dettlaff of cluster Test-Cluster is offline, seen from olgierd"));
        assertThat(found).filteredOn(problem -> problem.title().endsWith("is DEGRADED")).first()
                .satisfies(problem -> assertThat(problem.detail()).isEqualTo("ssd-part3 DEGRADED 42 59 0 too many errors"));
    }

    @Test
    void healthyStorageHasNoProblems() {
        Map<String, Object> quiet = Map.of("hostname", "eredin",
                "pools", List.of(Map.of("name", "rpool", "capacity", 13, "health", "ONLINE", "dataErrors", "No known data errors", "scan", "resilver",
                        "scanEnd", Instant.now().minus(Duration.ofDays(90)).getEpochSecond())),
                "smart", List.of(Map.of("device", "/dev/sda", "passed", true, "temperature", 52)),
                "proxmox", Map.of("version", "9.2.21", "services", List.of(Map.of("name", "pveproxy", "state", "active")),
                        "cluster", Map.of("name", "Test-Cluster", "quorate", true, "nodes", List.of(Map.of("name", "eredin", "online", true)))));

        assertThat(AgentReports.problems(quiet)).isEmpty();
    }

    @Test
    void readsTheNodeForItsWidget() {
        AgentReports.ProxmoxInfo node = AgentReports.proxmox(node());

        assertThat(node.version()).isEqualTo("9.2.21");
        assertThat(node.quorate()).isFalse();
        assertThat(node.nodes()).extracting(AgentReports.ClusterNodeInfo::name).containsExactly("eredin", "dettlaff");
        assertThat(AgentReports.proxmox(Map.of("hostname", "pi"))).isNull();
        assertThat(AgentReports.diskHealth(node())).extracting(AgentReports.DiskHealth::status).containsExactly("warning", "bad", "good");
    }
}
