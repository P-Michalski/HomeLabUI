package com.example.backend.application.service.agents;

import com.example.backend.application.service.problems.ProblemSources.Found;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class AgentReportsTest {
    private static final long GB = 1024L * 1024 * 1024;

    private static Map<String, Object> report() {
        return Map.ofEntries(
                Map.entry("hostname", "hl-extra"),
                Map.entry("version", "1.0.0"),
                Map.entry("cpu", Map.of("model", "Celeron", "cores", 4, "usagePercent", 12.5, "load", List.of(0.5, 0.4, 0.3))),
                Map.entry("memory", Map.of("total", 8 * GB, "used", 2 * GB, "swapTotal", 0, "swapUsed", 0)),
                Map.entry("disks", List.of(
                        Map.of("mount", "/", "device", "rpool", "fs", "zfs", "total", 100 * GB, "used", 50 * GB),
                        Map.of("mount", "/srv", "device", "/dev/sdb1", "fs", "ext4", "total", 100 * GB, "used", 96 * GB))),
                Map.entry("failedServices", List.of("smartd.service")),
                Map.entry("services", List.of(Map.of("name", "nginx", "state", "active"))),
                Map.entry("containers", List.of(
                        Map.of("name", "web", "state", "running", "status", "Up 2 hours (unhealthy)", "health", "unhealthy"),
                        Map.of("name", "backup", "state", "exited", "status", "Exited (0) 3 hours ago"),
                        Map.of("name", "db", "state", "exited", "status", "Exited (137) 5 minutes ago"),
                        Map.of("name", "proxy", "state", "running", "status", "Up 3 days"))),
                Map.entry("updates", Map.of("count", 4, "security", 1, "checkedAt", 1_800_000_000L, "packages", List.of("curl"))),
                Map.entry("rebootRequired", true),
                Map.entry("temperatures", List.of(Map.of("name", "coretemp Package id 0", "celsius", 88.0))),
                Map.entry("allowed", List.of("service:nginx", "container:*")));
    }

    @Test
    void findsWhatNeedsAttention() {
        List<Found> found = AgentReports.problems(report());

        assertThat(found).extracting(Found::title).containsExactlyInAnyOrder(
                "Disk /srv on hl-extra is 96% full",
                "Service smartd.service failed on hl-extra",
                "Container web on hl-extra is unhealthy",
                "Container db on hl-extra stopped with exit code 137",
                "hl-extra needs a reboot to finish updates",
                "1 security update waiting on hl-extra",
                "hl-extra is hot: coretemp Package id 0 at 88 °C");
        assertThat(found).filteredOn(problem -> problem.title().startsWith("Disk")).first()
                .satisfies(problem -> {
                    assertThat(problem.severity()).isEqualTo("bad");
                    assertThat(problem.key()).isEqualTo("disk//srv");
                    assertThat(problem.detail()).isEqualTo("4.0 GB free");
                });
    }

    @Test
    void aQuietHostHasNoProblems() {
        Map<String, Object> quiet = Map.of("hostname", "pi", "memory", Map.of("total", 4 * GB, "used", GB),
                "disks", List.of(Map.of("mount", "/", "total", 30 * GB, "used", 10 * GB)), "containers", List.of(), "failedServices", List.of());

        assertThat(AgentReports.problems(quiet)).isEmpty();
    }

    @Test
    void overviewSumsUpTheHost() {
        AgentReports.Overview overview = AgentReports.overview(report());

        assertThat(overview.cpuPercent()).isEqualTo(12.5);
        assertThat(overview.load()).containsExactly(0.5, 0.4, 0.3);
        assertThat(overview.diskPercent()).isEqualTo(96.0);
        assertThat(overview.containersRunning()).isEqualTo(2);
        assertThat(overview.containers()).isEqualTo(4);
        assertThat(overview.failedServices()).isEqualTo(1);
        assertThat(overview.updates()).isEqualTo(4);
        assertThat(overview.temperature()).isEqualTo(88.0);
    }

    @Test
    void marksWhatTheHostLetsHomeLabUiControl() {
        List<AgentReports.ServiceInfo> services = AgentReports.services(report(), List.of("service:nginx"));

        assertThat(services).containsExactly(
                new AgentReports.ServiceInfo("smartd.service", "failed", true, false),
                new AgentReports.ServiceInfo("nginx.service", "active", false, true));
        assertThat(AgentReports.containers(report(), List.of("container:proxy")))
                .extracting(AgentReports.ContainerInfo::name, AgentReports.ContainerInfo::controllable)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("web", false),
                        org.assertj.core.groups.Tuple.tuple("backup", false),
                        org.assertj.core.groups.Tuple.tuple("db", false),
                        org.assertj.core.groups.Tuple.tuple("proxy", true));
    }

    @Test
    void permissionsFollowTheAgentsRules() {
        List<String> allowed = List.of("service:nginx", "container:*", "updates.refresh");

        assertThat(AgentReports.permits(allowed, "service.restart", "nginx.service")).isTrue();
        assertThat(AgentReports.permits(allowed, "service.restart", "sshd")).isFalse();
        assertThat(AgentReports.permits(allowed, "container.stop", "anything")).isTrue();
        assertThat(AgentReports.permits(allowed, "updates.refresh", null)).isTrue();
        assertThat(AgentReports.permits(allowed, "reboot", null)).isFalse();
        assertThat(AgentReports.permits(allowed, "shell", "ls")).isFalse();
        assertThat(AgentReports.permits(allowed, "agent.update", "2.0.0")).isFalse();
        assertThat(AgentReports.permits(List.of("agent.update"), "agent.update", "2.0.0")).isTrue();
        assertThat(AgentReports.permits(null, "reboot", null)).isFalse();
    }

    @Test
    void metricsForTheHistoryChart() {
        assertThat(AgentReports.metrics(report())).containsExactly(
                Map.entry("cpu", 12.5), Map.entry("memory", 25.0), Map.entry("disk", 96.0));
    }
}
