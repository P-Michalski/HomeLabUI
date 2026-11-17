package com.example.backend.application.service.map;

import com.example.backend.application.dto.map.HomelabMapDtos.MapGraph;
import com.example.backend.application.dto.map.HomelabMapDtos.MapNode;
import com.example.backend.application.dto.problems.ProblemDtos.ProblemResponse;
import com.example.backend.application.service.map.HomelabMapAssembler.Source;
import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Kind;
import com.example.backend.application.service.map.Topology.Status;
import com.example.backend.domain.integrations.integration.IntegrationType;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

import static org.assertj.core.api.Assertions.assertThat;

class HomelabMapAssemblerTest {
    private static final UUID PROXMOX = UUID.fromString("00000001-0000-0000-0000-000000000000");
    private static final UUID PORTAINER = UUID.fromString("00000002-0000-0000-0000-000000000000");
    private static final UUID UPSNAP = UUID.fromString("00000003-0000-0000-0000-000000000000");
    private static final UUID UNIFI = UUID.fromString("00000004-0000-0000-0000-000000000000");
    private static final UUID KUMA = UUID.fromString("00000005-0000-0000-0000-000000000000");
    private static final UUID GLANCES = UUID.fromString("00000006-0000-0000-0000-000000000000");
    private static final UUID PIHOLE = UUID.fromString("00000007-0000-0000-0000-000000000000");
    private static final Function<String, String> DNS = host -> "tools.lan".equals(host) ? "192.168.1.143" : host;

    private static Source proxmox() {
        return new Source(PROXMOX, "Cluster", IntegrationType.PROXMOX, "https://192.168.1.197:8006", new Topology(List.of(
                Item.builder().key("cluster").kind(Kind.CLUSTER).label("lab").status(Status.OK).build(),
                Item.builder().key("node/olgierd").kind(Kind.SERVER).label("olgierd").status(Status.OK).parent("cluster")
                        .ips(List.of("192.168.1.197")).macs(List.of("AA:00:00:00:00:01")).build(),
                Item.builder().key("guest/911").kind(Kind.LXC).label("hl-tools").status(Status.OK).parent("node/olgierd")
                        .ips(List.of("192.168.1.143")).build(),
                Item.builder().key("guest/912").kind(Kind.VM).label("hl-homeassistant").status(Status.OFF).parent("node/olgierd").build())), null);
    }

    private static Source portainer() {
        return new Source(PORTAINER, "Portainer", IntegrationType.PORTAINER, "https://tools.lan:9443", new Topology(List.of(
                // The container comes before its host: parents are set once every item has a node.
                Item.builder().key("ctr/1/a").kind(Kind.CONTAINER).label("uptime-kuma").status(Status.OK).parent("env/1")
                        .ports(List.of(3001)).hint("louislam/uptime-kuma:1").build(),
                Item.builder().key("ctr/1/b").kind(Kind.CONTAINER).label("glances").status(Status.OK).parent("env/1")
                        .hint("nicolargo/glances").build(),
                Item.builder().key("ctr/1/c").kind(Kind.CONTAINER).label("pihole").status(Status.OFF).parent("env/1")
                        .hint("pihole/pihole").build(),
                Item.builder().key("env/1").kind(Kind.DOCKER_HOST).label("local").status(Status.OK).ips(List.of("tools.lan"))
                        .facts(Map.of("dockerVersion", "27.3")).build())), null);
    }

    private static Source service(UUID id, String name, IntegrationType type, String url) {
        return new Source(id, name, type, url, null, null);
    }

    private static MapNode node(MapGraph graph, String id) {
        return graph.nodes().stream().filter(node -> node.id().equals(id)).findFirst().orElseThrow(() -> new AssertionError("no node " + id));
    }

    private static ProblemResponse problem(UUID integration, String source, String severity, String title, Instant acknowledged) {
        return new ProblemResponse(1L, integration, "x", source, severity, title, null, Instant.EPOCH, Instant.EPOCH, acknowledged, null);
    }

    @Test
    void joinsTheDockerHostIntoTheContainerItRunsIn() {
        MapGraph graph = HomelabMapAssembler.assemble(List.of(portainer(), proxmox()), List.of(), DNS, Instant.EPOCH);

        // The Docker host is the same machine as the Proxmox container with its address, so there is one node.
        assertThat(graph.nodes()).noneMatch(node -> node.kind().equals("DOCKER_HOST"));
        MapNode tools = node(graph, "00000001:guest/911");
        assertThat(tools.integrations()).extracting(ref -> ref.type()).containsExactly("PROXMOX", "PORTAINER");
        assertThat(tools.facts()).containsEntry("dockerVersion", "27.3");
        assertThat(node(graph, "00000002:ctr/1/a").parent()).isEqualTo("00000001:guest/911");
        assertThat(node(graph, "00000001:guest/911").parent()).isEqualTo("00000001:node/olgierd");
        assertThat(node(graph, "00000001:node/olgierd").parent()).isEqualTo("00000001:cluster");
    }

    @Test
    void placesServicesInTheContainerThatPublishesTheirPortOrCarriesTheirName() {
        MapGraph graph = HomelabMapAssembler.assemble(List.of(proxmox(), portainer(),
                service(KUMA, "Kuma", IntegrationType.UPTIME_KUMA, "http://192.168.1.143:3001"),
                service(GLANCES, "Glances", IntegrationType.GLANCES, "http://tools.lan:61208"),
                service(PIHOLE, "Pi-hole", IntegrationType.PIHOLE, "http://192.168.1.50/admin")), List.of(), DNS, Instant.EPOCH);

        assertThat(node(graph, "svc:" + KUMA).parent()).isEqualTo("00000002:ctr/1/a");
        // Glances uses the host network, so no port is published: the image names it.
        assertThat(node(graph, "svc:" + GLANCES).parent()).isEqualTo("00000002:ctr/1/b");
        // Proxmox itself runs on the server its address points to.
        assertThat(node(graph, "svc:" + PROXMOX).parent()).isEqualTo("00000001:node/olgierd");
        // An address no integration describes gets a host of its own.
        assertThat(node(graph, "svc:" + PIHOLE).parent()).isEqualTo("host:192.168.1.50");
        assertThat(node(graph, "host:192.168.1.50").kind()).isEqualTo("HOST");
        assertThat(graph.sources()).extracting(source -> source.state()).contains("MAPPED", "SERVICE");
    }

    @Test
    void joinsWakeableDevicesByMacAndConnectsNetworkClients() {
        Source upsnap = new Source(UPSNAP, "UpSnap", IntegrationType.UPSNAP, "http://192.168.1.143:8090", new Topology(List.of(
                Item.builder().key("device/x").kind(Kind.DEVICE).label("Olgierd").status(Status.OK).macs(List.of("aa:00:00:00:00:01"))
                        .facts(Map.of("wakeable", true)).build(),
                Item.builder().key("device/y").kind(Kind.DEVICE).label("Desktop").status(Status.OFF).ips(List.of("192.168.1.60")).build())), null);
        Source unifi = new Source(UNIFI, "UniFi", IntegrationType.UNIFI, "https://192.168.1.188:8443", new Topology(List.of(
                Item.builder().key("device/sw").kind(Kind.NETWORK_DEVICE).label("Switch").status(Status.OK).build(),
                Item.builder().key("device/ap").kind(Kind.NETWORK_DEVICE).label("AP").status(Status.ERROR).parent("device/sw").build(),
                Item.builder().key("client/c").kind(Kind.CLIENT).label("olgierd").parent("device/sw").ips(List.of("192.168.1.197"))
                        .facts(Map.of("connection", "wired")).build(),
                Item.builder().key("client/d").kind(Kind.CLIENT).label("phone").parent("device/ap").ips(List.of("192.168.1.99")).build())), null);

        MapGraph graph = HomelabMapAssembler.assemble(List.of(upsnap, unifi, proxmox()), List.of(), DNS, Instant.EPOCH);

        MapNode server = node(graph, "00000001:node/olgierd");
        assertThat(server.facts()).containsEntry("wakeable", true).containsEntry("network", "wired");
        assertThat(node(graph, "00000003:device/y").parent()).isNull();
        assertThat(node(graph, "00000004:device/ap").parent()).isEqualTo("00000004:device/sw");
        assertThat(graph.links()).singleElement().satisfies(link -> {
            assertThat(link.from()).isEqualTo("00000004:device/sw");
            assertThat(link.to()).isEqualTo("00000001:node/olgierd");
        });
        // Clients never become nodes of their own.
        assertThat(graph.nodes()).noneMatch(node -> node.label().equals("phone"));
    }

    @Test
    void colorsTheNodeAProblemIsAbout() {
        MapGraph graph = HomelabMapAssembler.assemble(List.of(proxmox(), portainer(),
                        service(KUMA, "Kuma", IntegrationType.UPTIME_KUMA, "http://192.168.1.143:3001")),
                List.of(problem(PORTAINER, "PORTAINER_STOPPED_CONTAINERS", "bad", "pihole", null),
                        problem(PORTAINER, "PORTAINER_STOPPED_CONTAINERS", "warning", "glances", Instant.EPOCH),
                        problem(KUMA, "UNREACHABLE", "bad", "Kuma is unreachable", null),
                        problem(KUMA, "UPTIME_KUMA_PROBLEMS", "warning", "Website", null)),
                DNS, Instant.EPOCH);

        MapNode pihole = node(graph, "00000002:ctr/1/c");
        assertThat(pihole.status()).isEqualTo("ERROR");
        assertThat(pihole.problems()).hasSize(1);
        // An acknowledged problem is listed but does not colour the node.
        assertThat(node(graph, "00000002:ctr/1/b").status()).isEqualTo("OK");
        assertThat(node(graph, "00000002:ctr/1/b").problems()).singleElement().satisfies(problem -> assertThat(problem.acknowledged()).isTrue());
        MapNode kuma = node(graph, "svc:" + KUMA);
        assertThat(kuma.status()).isEqualTo("ERROR");
        assertThat(kuma.problems()).hasSize(2);
    }

    @Test
    void showsAnIntegrationThatCouldNotBeReadAsAServiceWithTheReason() {
        Source failed = new Source(PORTAINER, "Portainer", IntegrationType.PORTAINER, "https://192.168.1.143:9443", null, "Cannot reach Portainer.");

        MapGraph graph = HomelabMapAssembler.assemble(List.of(proxmox(), failed), List.of(), DNS, Instant.EPOCH);

        assertThat(node(graph, "svc:" + PORTAINER).parent()).isEqualTo("00000001:guest/911");
        assertThat(graph.sources()).filteredOn(source -> source.integrationId().equals(PORTAINER)).singleElement()
                .satisfies(source -> {
                    assertThat(source.state()).isEqualTo("FAILED");
                    assertThat(source.message()).isEqualTo("Cannot reach Portainer.");
                });
    }

    @Test
    void twoIntegrationsOfTheSameClusterShowItOnce() {
        UUID second = UUID.fromString("00000008-0000-0000-0000-000000000000");
        Source other = new Source(second, "Cluster via dettlaff", IntegrationType.PROXMOX, "https://192.168.1.198:8006", new Topology(List.of(
                Item.builder().key("cluster").kind(Kind.CLUSTER).label("lab").status(Status.OK).build(),
                Item.builder().key("node/olgierd").kind(Kind.SERVER).label("olgierd").status(Status.OK).parent("cluster")
                        .ips(List.of("192.168.1.197")).build(),
                Item.builder().key("guest/911").kind(Kind.LXC).label("hl-tools").status(Status.OK).parent("node/olgierd")
                        .ips(List.of("192.168.1.143")).build())), null);

        MapGraph graph = HomelabMapAssembler.assemble(List.of(proxmox(), other), List.of(), DNS, Instant.EPOCH);

        assertThat(graph.nodes()).filteredOn(node -> node.kind().equals("CLUSTER")).singleElement()
                .satisfies(cluster -> assertThat(cluster.integrations()).hasSize(2));
        assertThat(graph.nodes()).filteredOn(node -> node.label().equals("hl-tools")).hasSize(1);
        assertThat(node(graph, "svc:" + second).parent()).isEqualTo("host:192.168.1.198");
    }

    @Test
    void ignoresUplinkLoops() {
        Source unifi = new Source(UNIFI, "UniFi", IntegrationType.UNIFI, "https://192.168.1.188:8443", new Topology(List.of(
                Item.builder().key("device/a").kind(Kind.NETWORK_DEVICE).label("A").status(Status.OK).parent("device/b").build(),
                Item.builder().key("device/b").kind(Kind.NETWORK_DEVICE).label("B").status(Status.OK).parent("device/a").build())), null);

        MapGraph graph = HomelabMapAssembler.assemble(List.of(unifi), List.of(), DNS, Instant.EPOCH);

        assertThat(node(graph, "00000004:device/a").parent()).isEqualTo("00000004:device/b");
        assertThat(node(graph, "00000004:device/b").parent()).isNull();
    }
}
