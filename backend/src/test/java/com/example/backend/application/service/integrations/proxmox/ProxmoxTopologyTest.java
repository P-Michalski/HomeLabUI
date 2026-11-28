package com.example.backend.application.service.integrations.proxmox;

import com.example.backend.application.service.map.Topology;
import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Kind;
import com.example.backend.application.service.map.Topology.Status;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class ProxmoxTopologyTest {
    @Test
    void describesTheClusterItsServersAndTheirGuests() {
        List<Map<String, Object>> status = List.of(
                Map.of("type", "cluster", "name", "lab", "quorate", 1, "nodes", 2),
                Map.of("type", "node", "name", "olgierd", "ip", "192.168.1.197"));
        List<Map<String, Object>> resources = List.of(
                Map.of("type", "node", "node", "olgierd", "status", "online", "cpu", 0.1, "maxcpu", 4, "mem", 1, "maxmem", 2, "uptime", 60),
                Map.of("type", "node", "node", "eredin", "status", "offline"),
                Map.of("type", "lxc", "vmid", 911, "name", "hl-tools", "node", "olgierd", "status", "running", "cpu", 0.2, "maxmem", 4),
                Map.of("type", "qemu", "vmid", 912, "name", "hl-ha", "node", "olgierd", "status", "stopped"),
                Map.of("type", "qemu", "vmid", 9000, "name", "template", "node", "olgierd", "status", "stopped", "template", 1));

        Topology topology = ProxmoxService.toTopology(status, resources,
                Map.of(911L, new ProxmoxService.GuestAddresses(List.of("192.168.1.143"), List.of("bc:24:11:00:00:01"))));

        assertThat(topology.items()).extracting(Item::key)
                .containsExactly("cluster", "node/olgierd", "node/eredin", "guest/911", "guest/912");
        Item olgierd = topology.items().get(1);
        assertThat(olgierd.parent()).isEqualTo("cluster");
        assertThat(olgierd.ips()).containsExactly("192.168.1.197");
        assertThat(topology.items().get(2).status()).isEqualTo(Status.ERROR);
        Item tools = topology.items().get(3);
        assertThat(tools.kind()).isEqualTo(Kind.LXC);
        assertThat(tools.parent()).isEqualTo("node/olgierd");
        assertThat(tools.ips()).containsExactly("192.168.1.143");
        assertThat(tools.macs()).containsExactly("bc:24:11:00:00:01");
        Item ha = topology.items().get(4);
        assertThat(ha.kind()).isEqualTo(Kind.VM);
        // Stopped on purpose is not a fault.
        assertThat(ha.status()).isEqualTo(Status.OFF);
        assertThat(ha.facts()).doesNotContainKey("uptime");
    }

    @Test
    void aStandaloneServerHasNoClusterAbove() {
        Topology topology = ProxmoxService.toTopology(List.of(Map.of("type", "node", "name", "pve", "ip", "10.0.0.2")),
                List.of(Map.of("type", "node", "node", "pve", "status", "online")), Map.of());

        assertThat(topology.items()).singleElement().satisfies(item -> {
            assertThat(item.kind()).isEqualTo(Kind.SERVER);
            assertThat(item.parent()).isNull();
        });
    }
}
