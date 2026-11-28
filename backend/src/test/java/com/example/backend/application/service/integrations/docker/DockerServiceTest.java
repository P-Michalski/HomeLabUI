package com.example.backend.application.service.integrations.docker;

import com.example.backend.application.dto.integrations.docker.DockerDtos.Container;
import com.example.backend.application.dto.integrations.docker.DockerDtos.Stack;
import com.example.backend.application.service.map.Topology;
import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Status;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Answer shapes copied from Docker Engine 26.1 (API 1.45) in the test lab. */
class DockerServiceTest {
    private static Map<String, Object> container(String id, String name, String state, String status, String project, List<Map<String, Object>> ports) {
        return Map.of("Id", id, "Names", List.of("/" + name), "Image", "img/" + name, "State", state, "Status", status,
                "Labels", project == null ? Map.of("maintainer", "x", "secret.env", "hidden") : Map.of("com.docker.compose.project", project,
                        "com.docker.compose.service", name),
                "Ports", ports, "Created", 1_794_600_000L);
    }

    private static final List<Map<String, Object>> CONTAINERS = List.of(
            container("a".repeat(64), "stack-n8n-1", "running", "Up 3 hours", "stack",
                    List.of(Map.of("PrivatePort", 5678, "PublicPort", 5678, "Type", "tcp"), Map.of("PrivatePort", 5678, "PublicPort", 5678, "Type", "tcp", "IP", "::"))),
            container("b".repeat(64), "stack-healthchecks-1", "running", "Up 3 hours (unhealthy)", "stack", List.of()),
            container("c".repeat(64), "stack-old-1", "exited", "Exited (137) 2 days ago", "stack", List.of()),
            container("d".repeat(64), "loose", "running", "Up 1 minute (health: starting)", null, List.of()));

    @Test
    void readsContainersWithHealthPortsAndProjectAndListsProblemsFirst() {
        List<Container> containers = DockerService.toContainers(CONTAINERS);

        assertThat(containers).extracting(Container::name).containsExactly("stack-healthchecks-1", "stack-old-1", "loose", "stack-n8n-1");
        assertThat(containers.get(0).health()).isEqualTo("unhealthy");
        assertThat(containers.get(2).health()).isEqualTo("starting");
        assertThat(containers.get(3).ports()).containsExactly(5678);
        assertThat(containers.get(3).project()).isEqualTo("stack");
        // Only the Compose project label is passed on.
        assertThat(containers.toString()).doesNotContain("secret.env");
    }

    @Test
    void groupsComposeProjects() {
        List<Stack> stacks = DockerService.toStacks(DockerService.toContainers(CONTAINERS));

        assertThat(stacks).singleElement().satisfies(stack -> {
            assertThat(stack.name()).isEqualTo("stack");
            assertThat(stack.running()).isEqualTo(2);
            assertThat(stack.total()).isEqualTo(3);
        });
    }

    @Test
    void describesTheHostAndItsContainersForTheMap() {
        Topology topology = DockerService.toTopology("192.168.1.166", "hl-ai-net", "26.1.5", DockerService.toContainers(CONTAINERS));

        Item host = topology.items().get(0);
        assertThat(host.ips()).containsExactly("192.168.1.166");
        assertThat(topology.items().subList(1, 5)).allSatisfy(item -> assertThat(item.parent()).isEqualTo("host"));
        assertThat(topology.items()).extracting(Item::status).containsExactly(Status.OK, Status.WARNING, Status.OFF, Status.OK, Status.OK);
    }

    @Test
    void onlyKnownActionsOnContainerIdsReachTheEngine() {
        DockerService service = new DockerService(null);

        assertThatThrownBy(() -> service.control(null, "kill", "a".repeat(64))).hasMessageContaining("Unsupported action");
        assertThatThrownBy(() -> service.control(null, "stop", "../../images")).hasMessageContaining("not a Docker container ID");
    }
}
