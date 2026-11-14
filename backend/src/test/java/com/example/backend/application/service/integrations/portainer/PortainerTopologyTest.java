package com.example.backend.application.service.integrations.portainer;

import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Kind;
import com.example.backend.application.service.map.Topology.Status;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class PortainerTopologyTest {
    private static Map<String, Object> container(String id, String name, String state, String status, List<Map<String, Object>> ports) {
        return Map.of("Id", id, "Names", List.of("/" + name), "Image", "img/" + name, "State", state, "Status", status, "Ports", ports);
    }

    @Test
    void aLocalSocketIsOnTheMachinePortainerRunsOn() {
        List<Item> items = PortainerService.toTopologyItems(Map.of("Id", 3, "Name", "local", "Type", 1, "Status", 1, "URL", "unix:///var/run/docker.sock"),
                List.of(container("a1", "web", "running", "Up 2 hours", List.of(Map.of("PrivatePort", 80, "PublicPort", 8080), Map.of("PrivatePort", 443))),
                        container("b2", "db", "running", "Up 2 hours (unhealthy)", List.of()),
                        container("c3", "old", "exited", "Exited (0) 3 days ago", List.of()),
                        container("d4", "broken", "dead", "Dead", List.of())),
                "192.168.1.143");

        Item host = items.get(0);
        assertThat(host.kind()).isEqualTo(Kind.DOCKER_HOST);
        assertThat(host.ips()).containsExactly("192.168.1.143");
        assertThat(items.subList(1, 5)).allSatisfy(item -> assertThat(item.parent()).isEqualTo("env/3"));
        assertThat(items.get(1).label()).isEqualTo("web");
        assertThat(items.get(1).ports()).containsExactly(8080);
        assertThat(items).extracting(Item::status).containsExactly(Status.OK, Status.OK, Status.WARNING, Status.OFF, Status.ERROR);
    }

    @Test
    void anAgentIsOnTheMachineInItsUrl() {
        List<Item> items = PortainerService.toTopologyItems(Map.of("Id", 4, "Name", "media", "Type", 2, "Status", 2, "URL", "tcp://192.168.1.150:9001"),
                List.of(), "192.168.1.143");

        assertThat(items).singleElement().satisfies(item -> {
            assertThat(item.ips()).containsExactly("192.168.1.150");
            assertThat(item.status()).isEqualTo(Status.ERROR);
        });
    }
}
