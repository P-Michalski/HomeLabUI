package com.example.backend.application.service.integrations;

import com.example.backend.application.dto.integrations.widget.DashboardResponse;
import com.example.backend.application.dto.integrations.widget.export.*;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.UserDashboardTemplate;
import com.example.backend.domain.integrations.widget.UserDashboardTemplateRepository;
import com.example.backend.domain.integrations.widget.WidgetType;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import tools.jackson.databind.json.JsonMapper;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class BoardSharingServiceTest {
    private final User alice = User.builder().id(UUID.randomUUID()).username("alice").firstName("Alice").role(Role.USER).build();
    private final User bob = User.builder().id(UUID.randomUUID()).username("bob").role(Role.USER).build();
    private final User admin = User.builder().id(UUID.randomUUID()).username("admin").role(Role.ADMIN).build();
    private final List<UserDashboardTemplate> stored = new ArrayList<>();

    private final DashboardService dashboards = mock(DashboardService.class);
    private final DashboardTemplateCatalog catalog = mock(DashboardTemplateCatalog.class);
    private final UserDashboardTemplateRepository templates = mock(UserDashboardTemplateRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final IntegrationSecurityService security = mock(IntegrationSecurityService.class);
    private BoardSharingService service;

    private static final WidgetExportDto NODES = new WidgetExportDto(IntegrationType.PROXMOX, WidgetType.PROXMOX_NODES, 0, 0, 8, 5, Map.of());

    @BeforeEach
    void setUp() {
        when(catalog.getTemplates()).thenReturn(List.of(new DashboardTemplate("docker", "Docker", "", "pi pi-box", List.of(NODES))));
        when(templates.save(any())).thenAnswer(call -> {
            stored.add(call.getArgument(0));
            return call.getArgument(0);
        });
        when(templates.findVisibleTo(any())).thenAnswer(call -> stored.stream()
                .filter(t -> t.isShared() || t.getOwnerId().equals(call.getArgument(0))).toList());
        when(templates.findById(any())).thenAnswer(call -> stored.stream().filter(t -> t.getId().equals(call.getArgument(0))).findFirst());
        for (User user : List.of(alice, bob, admin)) {
            when(users.findById(user.getId())).thenReturn(Optional.of(user));
        }
        Integration proxmox = new Integration();
        proxmox.setId(UUID.randomUUID());
        proxmox.setType(IntegrationType.PROXMOX);
        when(security.getAllowedIntegrationsForUser(any())).thenReturn(List.of(proxmox));
        when(dashboards.exportDashboard(any(), any())).thenReturn(new DashboardExportDto(DashboardExportDto.FORMAT, 1, "Lab board", List.of(NODES)));
        service = new BoardSharingService(dashboards, catalog, templates, users, security, JsonMapper.builder().build());
    }

    @Test
    void savedTemplatesAreListedAfterTheBuiltInOnesForWhoMaySeeThem() {
        DashboardTemplateResponse mine = service.saveAsTemplate(alice, UUID.randomUUID(), "", "My lab", false);
        assertTrue(mine.id().startsWith("user:"));
        assertEquals("Lab board", mine.name(), "an empty name falls back to the dashboard's");
        assertEquals("Alice", mine.owner());

        List<DashboardTemplateResponse> forAlice = service.templates(alice);
        assertEquals(List.of("docker", mine.id()), forAlice.stream().map(DashboardTemplateResponse::id).toList());
        assertTrue(forAlice.get(1).mine());
        assertEquals(1, forAlice.get(1).widgetCount());

        assertEquals(1, service.templates(bob).size(), "a private template stays private");
        service.saveAsTemplate(alice, UUID.randomUUID(), "Shared", null, true);
        DashboardTemplateResponse shared = service.templates(bob).get(1);
        assertTrue(shared.shared());
        assertFalse(shared.mine());
    }

    @Test
    void aSavedTemplateCreatesADashboardWithTheUsersIntegrations() {
        DashboardTemplateResponse saved = service.saveAsTemplate(alice, UUID.randomUUID(), "Lab", null, true);
        when(dashboards.createFromWidgets(eq(bob), eq("Lab"), any(), any())).thenReturn(new DashboardResponse(UUID.randomUUID(), "Lab"));

        service.createFromTemplate(bob, new CreateFromTemplateRequest(saved.id(), Map.of()));

        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<WidgetExportDto>> widgets = ArgumentCaptor.forClass(List.class);
        verify(dashboards).createFromWidgets(eq(bob), eq("Lab"), widgets.capture(), any());
        assertEquals(List.of(NODES), widgets.getValue());
    }

    @Test
    void builtInTemplatesStillGoThroughTheCatalog() {
        CreateFromTemplateRequest request = new CreateFromTemplateRequest("docker", Map.of());
        service.createFromTemplate(alice, request);
        verify(dashboards).createFromTemplate(alice, request);
    }

    @Test
    void onlyTheOwnerOrAnAdminDeletesATemplate() {
        DashboardTemplateResponse shared = service.saveAsTemplate(alice, UUID.randomUUID(), "Shared", null, true);
        DashboardTemplateResponse hidden = service.saveAsTemplate(alice, UUID.randomUUID(), "Hidden", null, false);

        assertThrows(AccessDeniedException.class, () -> service.deleteTemplate(bob, shared.id()));
        assertThrows(ResourceNotFoundException.class, () -> service.deleteTemplate(bob, hidden.id()));
        assertThrows(ResourceNotFoundException.class, () -> service.deleteTemplate(bob, "user:not-a-uuid"));
        service.deleteTemplate(admin, shared.id());
        service.deleteTemplate(alice, hidden.id());
        verify(templates, times(2)).delete(any());
    }

    @Test
    void onlyAdminsCopyDashboardsToOtherUsers() {
        UUID board = UUID.randomUUID();
        assertThrows(AccessDeniedException.class, () -> service.copyToUser(alice, board, bob.getId()));

        when(dashboards.createFromWidgets(eq(bob), eq("Lab board"), any(), any())).thenReturn(new DashboardResponse(UUID.randomUUID(), "Lab board"));
        assertEquals("Lab board", service.copyToUser(admin, board, bob.getId()).name());
        verify(dashboards).exportDashboard(board, admin.getId());
    }

    @Test
    void aCopyTheOtherUserCannotUseSaysWhy() {
        when(dashboards.createFromWidgets(any(), any(), any(), any())).thenThrow(new IllegalStateException("none"));
        IllegalStateException error = assertThrows(IllegalStateException.class, () -> service.copyToUser(admin, UUID.randomUUID(), bob.getId()));
        assertTrue(error.getMessage().startsWith("bob cannot read"));
    }
}
