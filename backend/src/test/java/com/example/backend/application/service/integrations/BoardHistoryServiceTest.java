package com.example.backend.application.service.integrations;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.time.*;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class BoardHistoryServiceTest {
    private final List<DashboardVersion> versions = new ArrayList<>();
    private final List<DashboardWidget> widgets = new ArrayList<>();
    private final UUID owner = UUID.randomUUID();
    private final Dashboard board = Dashboard.builder().id(UUID.randomUUID()).userId(owner).name("Lab").icon("pi-server").build();
    private final Integration proxmox = Integration.builder().id(UUID.randomUUID()).name("Proxmox").type(IntegrationType.PROXMOX).build();
    private Instant now = Instant.parse("2026-11-23T10:00:00Z");
    private BoardHistoryService service;

    @BeforeEach
    void setUp() {
        DashboardVersionRepository versionRepository = mock(DashboardVersionRepository.class);
        when(versionRepository.save(any())).thenAnswer(call -> {
            DashboardVersion version = call.getArgument(0);
            version.setId(UUID.randomUUID());
            versions.add(version);
            return version;
        });
        when(versionRepository.findByDashboardIdOrderByCreatedAtDesc(any())).thenAnswer(call -> versions.stream()
                .sorted(Comparator.comparing(DashboardVersion::getCreatedAt).reversed()).toList());
        when(versionRepository.findFirstByDashboardIdOrderByCreatedAtDesc(any())).thenAnswer(call -> versions.stream()
                .max(Comparator.comparing(DashboardVersion::getCreatedAt)));
        when(versionRepository.findByIdAndDashboardId(any(), any())).thenAnswer(call -> versions.stream()
                .filter(version -> version.getId().equals(call.getArgument(0))).findFirst());
        doAnswer(call -> {
            versions.removeAll((Collection<?>) call.getArgument(0));
            return null;
        }).when(versionRepository).deleteAll(any());

        DashboardRepository dashboards = mock(DashboardRepository.class);
        when(dashboards.findById(board.getId())).thenReturn(Optional.of(board));
        DashboardWidgetRepository widgetRepository = mock(DashboardWidgetRepository.class);
        when(widgetRepository.findAllByDashboardId(board.getId())).thenAnswer(call -> List.copyOf(widgets));
        when(widgetRepository.save(any())).thenAnswer(call -> {
            widgets.add(call.getArgument(0));
            return call.getArgument(0);
        });
        doAnswer(call -> {
            widgets.removeAll((Collection<?>) call.getArgument(0));
            return null;
        }).when(widgetRepository).deleteAll(any());
        IntegrationRepository integrations = mock(IntegrationRepository.class);
        when(integrations.findById(proxmox.getId())).thenReturn(Optional.of(proxmox));

        service = new BoardHistoryService(versionRepository, dashboards, widgetRepository, integrations, JsonMapper.builder().build());
        service.useClock(new Clock() {
            public ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            public Clock withZone(ZoneId zone) {
                return this;
            }

            public Instant instant() {
                return now;
            }
        });
        widgets.add(widget(proxmox, 0));
        widgets.add(widget(Integration.builder().id(UUID.randomUUID()).name("Gone").type(IntegrationType.GLANCES).build(), 4));
    }

    private DashboardWidget widget(Integration integration, int y) {
        return DashboardWidget.builder().userId(owner).dashboardId(board.getId()).integration(integration).type(WidgetType.PROXMOX_NODES)
                .positionX(0).positionY(y).width(12).height(4).settings(Map.of("title", "Nodes")).build();
    }

    @Test
    void keepsOneVersionPerEditingSession() {
        service.beforeChange(board.getId());
        now = now.plusSeconds(60);
        service.beforeChange(board.getId());
        assertEquals(1, versions.size());

        now = now.plus(Duration.ofMinutes(11));
        service.beforeChange(board.getId());
        assertEquals(2, versions.size());
        assertEquals(2, versions.get(0).getWidgetCount());
    }

    @Test
    void keepsTheLastThirtyVersions() {
        for (int i = 0; i < 35; i++) {
            service.beforeChange(board.getId());
            now = now.plus(Duration.ofMinutes(11));
        }
        assertEquals(BoardHistoryService.KEPT, versions.size());
    }

    @Test
    void restoresAVersionAndKeepsTheStateBeforeIt() {
        service.beforeChange(board.getId());
        UUID first = versions.get(0).getId();
        widgets.clear();
        board.setName("Renamed");

        BoardHistoryService.RestoreResult result = service.restore(board.getId(), first, owner);

        assertEquals(new BoardHistoryService.RestoreResult(1, 1), result, "the widget of the deleted integration is left out");
        assertEquals("Lab", board.getName());
        assertEquals(1, widgets.size());
        assertEquals(Map.of("title", "Nodes"), widgets.get(0).getSettings());
        assertEquals("RESTORE", versions.get(1).getReason());
        assertEquals(0, versions.get(1).getWidgetCount(), "the empty state before the restore can be restored too");
    }

    @Test
    void showsVersionsOnlyToTheOwner() {
        assertThrows(RuntimeException.class, () -> service.list(board.getId(), UUID.randomUUID()));
    }
}
