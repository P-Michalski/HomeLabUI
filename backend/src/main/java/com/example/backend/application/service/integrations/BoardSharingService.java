package com.example.backend.application.service.integrations;

import com.example.backend.application.dto.integrations.widget.DashboardResponse;
import com.example.backend.application.dto.integrations.widget.export.*;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.UserDashboardTemplate;
import com.example.backend.domain.integrations.widget.UserDashboardTemplateRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Passing dashboards around: templates users save from their own dashboards (for themselves or shared
 * with everyone), and copies an administrator makes for another user. Either way the widgets are matched
 * to the receiving user's integrations, and widgets of integrations they do not have are left out.
 */
@Service
@RequiredArgsConstructor
public class BoardSharingService {
    static final String CUSTOM_PREFIX = "user:";
    static final int MAX_TEMPLATES_PER_USER = 50;
    private static final TypeReference<List<WidgetExportDto>> WIDGET_LIST = new TypeReference<>() {
    };

    private final DashboardService dashboardService;
    private final DashboardTemplateCatalog catalog;
    private final UserDashboardTemplateRepository templates;
    private final UserRepository users;
    private final IntegrationSecurityService securityService;
    private final JsonMapper jsonMapper;

    /** Built-in templates first, then the user's own and shared ones. */
    @Transactional(readOnly = true)
    public List<DashboardTemplateResponse> templates(User user) {
        Set<IntegrationType> available = securityService.getAllowedIntegrationsForUser(user).stream()
                .map(Integration::getType).collect(Collectors.toSet());
        Map<UUID, String> owners = new HashMap<>();
        List<DashboardTemplateResponse> custom = templates.findVisibleTo(user.getId()).stream()
                .map(saved -> DashboardTemplateResponse.of(toTemplate(saved), available, true,
                        saved.getOwnerId().equals(user.getId()), saved.isShared(),
                        owners.computeIfAbsent(saved.getOwnerId(), this::displayName)))
                .toList();
        return Stream.concat(catalog.getTemplates().stream().map(template -> DashboardTemplateResponse.builtIn(template, available)), custom.stream())
                .toList();
    }

    @Transactional
    public DashboardResponse createFromTemplate(User user, CreateFromTemplateRequest request) {
        if (!request.templateId().startsWith(CUSTOM_PREFIX)) {
            return dashboardService.createFromTemplate(user, request);
        }
        UserDashboardTemplate saved = visibleTemplate(user, request.templateId());
        return dashboardService.createFromWidgets(user, saved.getName(), readWidgets(saved), request.integrations());
    }

    /** Saves one of the user's dashboards as a template. */
    @Transactional
    public DashboardTemplateResponse saveAsTemplate(User user, UUID dashboardId, String name, String description, boolean shared) {
        if (templates.countByOwnerId(user.getId()) >= MAX_TEMPLATES_PER_USER) {
            throw new IllegalStateException("You can keep at most " + MAX_TEMPLATES_PER_USER + " templates.");
        }
        DashboardExportDto board = dashboardService.exportDashboard(dashboardId, user.getId());
        if (board.widgets().isEmpty()) {
            throw new IllegalStateException("Add widgets to the dashboard before saving it as a template.");
        }
        String title = name == null || name.isBlank() ? board.layoutName() : name.trim();
        UserDashboardTemplate saved = templates.save(UserDashboardTemplate.builder()
                .id(UUID.randomUUID())
                .ownerId(user.getId())
                .name(cut(title, 60))
                .description(description == null || description.isBlank() ? null : cut(description.trim(), 300))
                .shared(shared)
                .widgets(jsonMapper.writeValueAsString(board.widgets()))
                .build());
        Set<IntegrationType> available = securityService.getAllowedIntegrationsForUser(user).stream()
                .map(Integration::getType).collect(Collectors.toSet());
        return DashboardTemplateResponse.of(toTemplate(saved), available, true, true, shared, displayName(user.getId()));
    }

    /** The owner deletes their template; an administrator may delete any. */
    @Transactional
    public void deleteTemplate(User user, String templateId) {
        UserDashboardTemplate saved = visibleTemplate(user, templateId);
        if (!saved.getOwnerId().equals(user.getId()) && user.getRole() != Role.ADMIN) {
            throw new AccessDeniedException("Only the person who saved this template can delete it.");
        }
        templates.delete(saved);
    }

    /** An administrator gives another user a copy of one of their dashboards, using that user's integrations. */
    @Transactional
    public DashboardResponse copyToUser(User admin, UUID dashboardId, UUID targetUserId) {
        if (admin.getRole() != Role.ADMIN) {
            throw new AccessDeniedException("Only administrators can give dashboards to other users.");
        }
        User target = users.findById(targetUserId).orElseThrow(() -> new ResourceNotFoundException("User not found"));
        DashboardExportDto board = dashboardService.exportDashboard(dashboardId, admin.getId());
        try {
            return dashboardService.createFromWidgets(target, board.layoutName(), board.widgets(), Map.of());
        } catch (IllegalStateException e) {
            throw new IllegalStateException(target.getUsername() + " cannot read any of the integrations this dashboard uses. "
                    + "Give them access to at least one first.");
        }
    }

    private UserDashboardTemplate visibleTemplate(User user, String templateId) {
        UUID id;
        try {
            id = UUID.fromString(templateId.substring(CUSTOM_PREFIX.length()));
        } catch (RuntimeException e) {
            throw new ResourceNotFoundException("Dashboard template not found");
        }
        return templates.findById(id)
                .filter(saved -> saved.isShared() || saved.getOwnerId().equals(user.getId()) || user.getRole() == Role.ADMIN)
                .orElseThrow(() -> new ResourceNotFoundException("Dashboard template not found"));
    }

    private DashboardTemplate toTemplate(UserDashboardTemplate saved) {
        return new DashboardTemplate(CUSTOM_PREFIX + saved.getId(), saved.getName(), saved.getDescription() == null ? "" : saved.getDescription(),
                saved.isShared() ? "pi pi-users" : "pi pi-bookmark", readWidgets(saved));
    }

    private List<WidgetExportDto> readWidgets(UserDashboardTemplate saved) {
        return jsonMapper.readValue(saved.getWidgets(), WIDGET_LIST);
    }

    private String displayName(UUID userId) {
        return users.findById(userId).map(user -> {
            String full = Stream.of(user.getFirstName(), user.getLastName()).filter(Objects::nonNull).filter(part -> !part.isBlank())
                    .collect(Collectors.joining(" "));
            return full.isBlank() ? user.getUsername() : full;
        }).orElse("?");
    }

    private static String cut(String text, int max) {
        return text.length() <= max ? text : text.substring(0, max);
    }
}
