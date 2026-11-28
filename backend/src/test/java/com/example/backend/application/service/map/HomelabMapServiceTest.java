package com.example.backend.application.service.map;

import com.example.backend.application.dto.map.HomelabMapDtos.MapGraph;
import com.example.backend.application.service.ProblemLogService;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Kind;
import com.example.backend.application.service.map.Topology.Status;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class HomelabMapServiceTest {
    private final IntegrationSecurityService security = mock(IntegrationSecurityService.class);
    private final ProblemLogService problems = mock(ProblemLogService.class);
    private final IntegrationAdapter proxmox = mock(IntegrationAdapter.class);
    private final IntegrationAdapter portainer = mock(IntegrationAdapter.class);
    private final User user = User.builder().id(UUID.randomUUID()).build();
    private final Integration cluster = Integration.builder().id(UUID.randomUUID()).name("Cluster").type(IntegrationType.PROXMOX)
            .url("https://192.168.1.197:8006").build();
    private final Integration docker = Integration.builder().id(UUID.randomUUID()).name("Portainer").type(IntegrationType.PORTAINER)
            .url("https://192.168.1.143:9443").build();
    private HomelabMapService service;

    @BeforeEach
    void setUp() {
        when(proxmox.getSupportedType()).thenReturn(IntegrationType.PROXMOX);
        when(portainer.getSupportedType()).thenReturn(IntegrationType.PORTAINER);
        when(proxmox.topology(any())).thenReturn(new Topology(List.of(
                Item.builder().key("node/olgierd").kind(Kind.SERVER).label("olgierd").status(Status.OK).ips(List.of("192.168.1.197")).build())));
        when(problems.open(user.getId())).thenReturn(List.of());
        service = new HomelabMapService(security, problems, List.of(proxmox, portainer));
    }

    @Test
    void readsOnlyTheIntegrationsTheUserMayRead() {
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(cluster));

        MapGraph graph = service.build(user, false);

        assertThat(graph.sources()).extracting(source -> source.integrationId()).containsExactly(cluster.getId());
        verify(portainer, never()).topology(any());
    }

    @Test
    void sharesATopologyForAWhileAndRefreshesItOnlyAfterAShortGap() {
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(cluster));

        service.build(user, false);
        service.build(user, false);
        // Read moments ago: "refresh now" does not ask the service again yet.
        service.build(user, true);

        verify(proxmox, times(1)).topology(cluster);
    }

    @Test
    void anIntegrationThatFailsIsShownWithItsReasonAndTheRestOfTheMapStays() {
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(cluster, docker));
        when(portainer.topology(any())).thenThrow(new IntegrationCallException("Cannot reach Portainer.", IntegrationCallException.Reason.UNREACHABLE));

        MapGraph graph = service.build(user, false);

        assertThat(graph.nodes()).extracting(node -> node.label()).contains("olgierd", "Cluster", "Portainer");
        assertThat(graph.sources()).filteredOn(source -> source.state().equals("FAILED")).singleElement()
                .satisfies(source -> assertThat(source.message()).isEqualTo("Cannot reach Portainer."));
    }
}
