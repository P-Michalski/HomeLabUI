package com.example.backend.application.service.integrations;

import com.example.backend.application.dto.integrations.widget.DashboardWidgetRequest;
import com.example.backend.application.dto.integrations.widget.export.CreateFromTemplateRequest;
import com.example.backend.application.dto.integrations.widget.export.DashboardExportDto;
import com.example.backend.application.dto.integrations.widget.export.DashboardTemplate;
import com.example.backend.application.dto.integrations.widget.export.WidgetExportDto;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.Dashboard;
import com.example.backend.domain.integrations.widget.DashboardRepository;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.DashboardWidgetRepository;
import com.example.backend.domain.integrations.widget.WidgetType;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class DashboardServiceTest {
    private static final int GRID_COLUMNS = 24;

    @Test
    void aBoardIconIsSavedOnlyOnTheOwnersBoardAndCanBeCleared() {
        Dashboard board = Dashboard.builder().id(UUID.randomUUID()).userId(userId).name("Lab").build();
        // The shared save() answer gives a board a new id, so the lookup is set up after it.
        when(dashboards.save(board)).thenReturn(board);
        when(dashboards.findById(board.getId())).thenReturn(Optional.of(board));

        assertEquals("pi-server", service.setIcon(board.getId(), userId, "pi-server").icon());
        assertEquals(null, service.setIcon(board.getId(), userId, " ").icon());
        assertThrows(AccessDeniedException.class, () -> service.setIcon(board.getId(), UUID.randomUUID(), "pi-home"));
    }

    private final UUID userId = UUID.randomUUID();
    private final User user = mock(User.class);
    private final DashboardRepository dashboards = mock(DashboardRepository.class);
    private final DashboardWidgetRepository widgets = mock(DashboardWidgetRepository.class);
    private final DashboardTemplateCatalog catalog = mock(DashboardTemplateCatalog.class);
    private final IntegrationSecurityService security = mock(IntegrationSecurityService.class);
    private final DashboardService service =
            new DashboardService(dashboards, widgets, catalog, mock(IntegrationService.class), security, mock(BoardHistoryService.class));

    @BeforeEach
    void setUp() {
        when(user.getId()).thenReturn(userId);
        when(dashboards.save(any())).thenAnswer(call -> {
            Dashboard dashboard = call.getArgument(0);
            dashboard.setId(UUID.randomUUID());
            return dashboard;
        });
    }

    @Test
    void tellsForEachWidgetWhetherTheUserMayRunItsActions() {
        Dashboard board = ownedDashboard(userId);
        Integration allowed = Integration.builder().id(UUID.randomUUID()).build();
        Integration readOnly = Integration.builder().id(UUID.randomUUID()).build();
        when(widgets.findAllByDashboardId(board.getId())).thenReturn(List.of(
                DashboardWidget.builder().id(UUID.randomUUID()).integration(allowed).type(WidgetType.PROXMOX_GUESTS).build(),
                DashboardWidget.builder().id(UUID.randomUUID()).integration(readOnly).type(WidgetType.PROXMOX_GUESTS).build(),
                DashboardWidget.builder().id(UUID.randomUUID()).type(WidgetType.PROXMOX_GUESTS).build()));
        when(security.executePermissions(user)).thenReturn(allowed.getId()::equals);

        assertEquals(List.of(true, false, false), service.getDashboardWidgets(board.getId(), user).stream()
                .map(widget -> widget.canExecute()).toList());
    }

    private Dashboard ownedDashboard(UUID owner) {
        Dashboard dashboard = Dashboard.builder().id(UUID.randomUUID()).userId(owner).name("Board").build();
        when(dashboards.findById(dashboard.getId())).thenReturn(Optional.of(dashboard));
        return dashboard;
    }

    private Integration integration(IntegrationType type) {
        Integration integration = mock(Integration.class);
        when(integration.getId()).thenReturn(UUID.randomUUID());
        when(integration.getType()).thenReturn(type);
        return integration;
    }

    private static WidgetExportDto proxmoxWidget() {
        return new WidgetExportDto(IntegrationType.PROXMOX, WidgetType.PROXMOX_NODES, 0, 0, 8, 5, null);
    }

    private void offerTemplate() {
        when(catalog.findById("t")).thenReturn(Optional.of(new DashboardTemplate("t", "T", "", "", List.of(proxmoxWidget()))));
    }

    @Test
    void theLastDashboardCannotBeDeleted() {
        Dashboard only = ownedDashboard(userId);
        when(dashboards.countByUserId(userId)).thenReturn(1L);

        assertThrows(IllegalStateException.class, () -> service.deleteDashboard(only.getId(), userId));
        verify(dashboards, never()).delete(any());
    }

    @Test
    void anotherUsersDashboardIsRefused() {
        Dashboard foreign = ownedDashboard(UUID.randomUUID());

        assertThrows(AccessDeniedException.class, () -> service.getDashboardWidgets(foreign.getId(), user));
        assertThrows(AccessDeniedException.class, () -> service.deleteDashboard(foreign.getId(), userId));
        assertThrows(AccessDeniedException.class, () -> service.addWidget(user, new DashboardWidgetRequest(
                UUID.randomUUID(), foreign.getId(), WidgetType.PROXMOX_NODES, 0, 0, 8, 5, Map.of())));
    }

    @Test
    void aFirstDashboardIsCreatedForNewUsers() {
        when(dashboards.findFirstByUserIdOrderByCreatedAtAsc(userId)).thenReturn(Optional.empty());

        service.getDashboards(userId);

        verify(dashboards).save(any());
    }

    @Test
    void aTemplateNeedsItsIntegrations() {
        offerTemplate();
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of());

        assertThrows(IllegalStateException.class, () -> service.createFromTemplate(user, new CreateFromTemplateRequest("t", null)));
        verify(dashboards, never()).save(any());
    }

    @Test
    void aTemplateLeavesOutWidgetsOfMissingIntegrations() {
        when(catalog.findById("t")).thenReturn(Optional.of(new DashboardTemplate("t", "T", "", "", List.of(
                proxmoxWidget(), new WidgetExportDto(IntegrationType.JELLYFIN, WidgetType.JELLYFIN_OVERVIEW, 8, 0, 10, 3, null)))));
        Integration proxmox = integration(IntegrationType.PROXMOX);
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(proxmox));

        service.createFromTemplate(user, new CreateFromTemplateRequest("t", null));

        ArgumentCaptor<DashboardWidget> saved = ArgumentCaptor.forClass(DashboardWidget.class);
        verify(widgets, times(1)).save(saved.capture());
        assertEquals(WidgetType.PROXMOX_NODES, saved.getValue().getType());
    }

    @Test
    void aTemplateUsesTheChosenIntegration() {
        offerTemplate();
        Integration first = integration(IntegrationType.PROXMOX);
        Integration second = integration(IntegrationType.PROXMOX);
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(first, second));

        service.createFromTemplate(user, new CreateFromTemplateRequest("t", Map.of(IntegrationType.PROXMOX, second.getId())));

        ArgumentCaptor<DashboardWidget> saved = ArgumentCaptor.forClass(DashboardWidget.class);
        verify(widgets, times(1)).save(saved.capture());
        assertEquals(second, saved.getValue().getIntegration());
    }

    @Test
    void anIntegrationTheUserCannotReadIsNotUsed() {
        offerTemplate();
        Integration allowed = integration(IntegrationType.PROXMOX);
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(allowed));

        assertThrows(IllegalStateException.class, () -> service.createFromTemplate(
                user, new CreateFromTemplateRequest("t", Map.of(IntegrationType.PROXMOX, UUID.randomUUID()))));
    }

    @Test
    void importLeavesExistingWidgetsAlone() {
        Integration allowed = integration(IntegrationType.PROXMOX);
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(allowed));

        service.importDashboard(user, new DashboardExportDto(null, null, "Imported", List.of(proxmoxWidget())), Map.of());

        verify(widgets, never()).deleteAll(any());
        verify(widgets, never()).delete(any());
        verify(dashboards).save(any());
    }

    @Test
    void importLeavesOutWidgetsOfMissingIntegrationsAndKeepsSizesOnTheGrid() {
        Integration proxmox = integration(IntegrationType.PROXMOX);
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(proxmox));
        WidgetExportDto kuma = new WidgetExportDto(IntegrationType.UPTIME_KUMA, WidgetType.UPTIME_KUMA_MONITORS, 0, 0, 4, 4, null);
        WidgetExportDto huge = new WidgetExportDto(IntegrationType.PROXMOX, WidgetType.PROXMOX_NODES, -5, 0, 5000, 0, null);

        service.importDashboard(user, new DashboardExportDto(DashboardExportDto.FORMAT, 1, "Lab", List.of(huge, kuma)), Map.of());

        ArgumentCaptor<DashboardWidget> saved = ArgumentCaptor.forClass(DashboardWidget.class);
        verify(widgets, times(1)).save(saved.capture());
        assertEquals(0, saved.getValue().getPositionX());
        assertEquals(200, saved.getValue().getWidth());
        assertEquals(1, saved.getValue().getHeight());
    }

    @Test
    void importRefusesOtherFilesAndBoardsWithNothingUsable() {
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of());
        assertThrows(IllegalStateException.class, () ->
                service.importDashboard(user, new DashboardExportDto("something-else", 1, "X", List.of(proxmoxWidget())), Map.of()));
        assertThrows(IllegalStateException.class, () ->
                service.importDashboard(user, new DashboardExportDto(null, null, "X", List.of(proxmoxWidget())), Map.of()));
        verify(dashboards, never()).save(any());
    }

    @Test
    void exportNamesItsFormat() {
        Dashboard board = ownedDashboard(userId);
        when(widgets.findAllByDashboardId(board.getId())).thenReturn(List.of());
        DashboardExportDto exported = service.exportDashboard(board.getId(), userId);
        assertEquals(DashboardExportDto.FORMAT, exported.format());
        assertEquals(DashboardExportDto.VERSION, exported.version());
    }

    @Test
    void shippedTemplatesAreValid() {
        List<DashboardTemplate> templates = new DashboardTemplateCatalog(JsonMapper.builder().build()).getTemplates();

        assertFalse(templates.isEmpty());
        assertEquals(templates.size(), templates.stream().map(DashboardTemplate::id).distinct().count());

        for (DashboardTemplate template : templates) {
            Set<String> occupied = new HashSet<>();
            assertFalse(template.widgets().isEmpty(), template.id());

            for (WidgetExportDto widget : template.widgets()) {
                String expectedPrefix = widget.requiredIntegration() == IntegrationType.ADGUARD_HOME
                        ? "ADGUARD_" : widget.requiredIntegration().name() + "_";
                assertTrue(widget.type().name().startsWith(expectedPrefix), template.id() + " " + widget.type());
                assertTrue(widget.x() + widget.width() <= GRID_COLUMNS, template.id() + " " + widget.type());

                for (int x = widget.x(); x < widget.x() + widget.width(); x++) {
                    for (int y = widget.y(); y < widget.y() + widget.height(); y++) {
                        assertTrue(occupied.add(x + ":" + y), template.id() + " overlap at " + widget.type());
                    }
                }
            }
        }
    }
}
