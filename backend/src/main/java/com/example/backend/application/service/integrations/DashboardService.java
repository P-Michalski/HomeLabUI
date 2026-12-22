package com.example.backend.application.service.integrations;

import com.example.backend.application.dto.integrations.widget.DashboardRequest;
import com.example.backend.application.dto.integrations.widget.DashboardResponse;
import com.example.backend.application.dto.integrations.widget.DashboardWidgetRequest;
import com.example.backend.application.dto.integrations.widget.DashboardWidgetResponse;
import com.example.backend.application.dto.integrations.widget.WidgetLayoutDto;
import com.example.backend.application.dto.integrations.widget.export.CreateFromTemplateRequest;
import com.example.backend.application.dto.integrations.widget.export.DashboardExportDto;
import com.example.backend.application.dto.integrations.widget.export.DashboardTemplate;
import com.example.backend.application.dto.integrations.widget.export.DashboardTemplateResponse;
import com.example.backend.application.dto.integrations.widget.export.WidgetExportDto;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.Dashboard;
import com.example.backend.domain.integrations.widget.DashboardRepository;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.DashboardWidgetRepository;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DashboardService {
    private static final String DEFAULT_DASHBOARD_NAME = "My Dashboard";
    private static final String IMPORTED_DASHBOARD_NAME = "Imported dashboard";
    private static final int MAX_NAME_LENGTH = 60;
    private static final int MAX_IMPORTED_WIDGETS = 300;

    private final DashboardRepository dashboardRepository;
    private final DashboardWidgetRepository widgetRepository;
    private final DashboardTemplateCatalog templateCatalog;
    private final IntegrationService integrationService;
    private final IntegrationSecurityService integrationSecurityService;
    private final BoardHistoryService history;

    private static DashboardWidgetResponse mapToResponse(DashboardWidget widget, Predicate<UUID> canExecute) {
        UUID integrationId = widget.getIntegration() == null ? null : widget.getIntegration().getId();
        return new DashboardWidgetResponse(
                widget.getId(),
                integrationId,
                widget.getType(),
                widget.getPositionX(),
                widget.getPositionY(),
                widget.getWidth(),
                widget.getHeight(),
                widget.getSettings(),
                integrationId != null && canExecute.test(integrationId)
        );
    }

    private static boolean needsNoIntegration(WidgetExportDto widget) {
        return widget.type() != null && widget.type().isStandalone();
    }

    private static DashboardResponse mapToResponse(Dashboard dashboard) {
        return new DashboardResponse(dashboard.getId(), dashboard.getName(), dashboard.getIcon());
    }

    private Dashboard getOwnedDashboard(UUID dashboardId, UUID userId) {
        Dashboard dashboard = dashboardRepository.findById(dashboardId)
                .orElseThrow(() -> new ResourceNotFoundException("Dashboard not found"));

        if (!dashboard.getUserId().equals(userId)) {
            throw new AccessDeniedException("This dashboard does not belong to you.");
        }
        return dashboard;
    }

    private Dashboard saveNewDashboard(UUID userId, String name) {
        return dashboardRepository.save(Dashboard.builder().userId(userId).name(name.trim()).build());
    }

    private Dashboard getOrCreateFirstDashboard(UUID userId) {
        return dashboardRepository.findFirstByUserIdOrderByCreatedAtAsc(userId)
                .orElseGet(() -> saveNewDashboard(userId, DEFAULT_DASHBOARD_NAME));
    }

    @Transactional
    public List<DashboardResponse> getDashboards(UUID userId) {
        getOrCreateFirstDashboard(userId);
        return dashboardRepository.findAllByUserIdOrderByCreatedAtAsc(userId).stream()
                .map(DashboardService::mapToResponse)
                .toList();
    }

    @Transactional
    public DashboardResponse createDashboard(UUID userId, DashboardRequest request) {
        return mapToResponse(saveNewDashboard(userId, request.name()));
    }

    @Transactional
    public DashboardResponse renameDashboard(UUID dashboardId, UUID userId, DashboardRequest request) {
        Dashboard dashboard = getOwnedDashboard(dashboardId, userId);
        history.beforeChange(dashboardId);
        dashboard.setName(request.name().trim());
        return mapToResponse(dashboardRepository.save(dashboard));
    }

    /** Sets the board's icon (a PrimeIcons name), or clears it with null to show the first letter again. */
    @Transactional
    public DashboardResponse setIcon(UUID dashboardId, UUID userId, String icon) {
        Dashboard dashboard = getOwnedDashboard(dashboardId, userId);
        history.beforeChange(dashboardId);
        dashboard.setIcon(icon == null || icon.isBlank() ? null : icon);
        return mapToResponse(dashboardRepository.save(dashboard));
    }

    @Transactional
    public void deleteDashboard(UUID dashboardId, UUID userId) {
        Dashboard dashboard = getOwnedDashboard(dashboardId, userId);
        if (dashboardRepository.countByUserId(userId) <= 1) {
            throw new IllegalStateException("You need to keep at least one dashboard.");
        }
        dashboardRepository.delete(dashboard);
    }

    public List<DashboardWidgetResponse> getDashboardWidgets(UUID dashboardId, User currentUser) {
        getOwnedDashboard(dashboardId, currentUser.getId());
        Predicate<UUID> canExecute = integrationSecurityService.executePermissions(currentUser);
        return widgetRepository.findAllByDashboardId(dashboardId).stream()
                .map(widget -> mapToResponse(widget, canExecute))
                .collect(Collectors.toList());
    }

    @Transactional
    public DashboardWidgetResponse addWidget(User currentUser, DashboardWidgetRequest request) {
        Integration integration = null;
        if (!request.type().isStandalone()) {
            if (request.integrationId() == null) {
                throw new IllegalStateException("This widget needs an integration.");
            }
            integrationSecurityService.verifyCanRead(currentUser, request.integrationId());
            integration = integrationService.getIntegrationEntityById(request.integrationId());
        }
        Dashboard dashboard = request.dashboardId() == null
                ? getOrCreateFirstDashboard(currentUser.getId())
                : getOwnedDashboard(request.dashboardId(), currentUser.getId());
        history.beforeChange(dashboard.getId());

        DashboardWidget widget = DashboardWidget.builder()
                .userId(currentUser.getId())
                .dashboardId(dashboard.getId())
                .integration(integration)
                .type(request.type())
                .positionX(request.positionX())
                .positionY(request.positionY())
                .width(request.width())
                .height(request.height())
                .settings(request.settings())
                .build();

        DashboardWidget saved = widgetRepository.save(widget);
        return mapToResponse(saved, integrationSecurityService.executePermissions(currentUser));
    }

    @Transactional
    public void removeWidget(UUID widgetId, UUID userId) {
        DashboardWidget widget = widgetRepository.findById(widgetId)
                .orElseThrow(() -> new ResourceNotFoundException("Widget not found"));

        if (!widget.getUserId().equals(userId)) {
            throw new AccessDeniedException("You cannot delete a widget that does not belong to you.");
        }
        history.beforeChange(widget.getDashboardId());

        widgetRepository.delete(widget);
    }

    @Transactional
    public void updateWidgetSettings(UUID widgetId, UUID userId, Map<String, Object> settings) {
        DashboardWidget widget = widgetRepository.findById(widgetId)
                .orElseThrow(() -> new ResourceNotFoundException("Widget not found"));

        if (!widget.getUserId().equals(userId)) {
            throw new AccessDeniedException("You cannot change a widget that does not belong to you.");
        }
        history.beforeChange(widget.getDashboardId());

        widget.setSettings(settings);
        widgetRepository.save(widget);
    }

    @Transactional
    public void saveLayout(List<WidgetLayoutDto> newLayout, UUID userId) {
        newLayout.stream().map(dto -> widgetRepository.findById(dto.id()).orElse(null))
                .filter(widget -> widget != null && widget.getUserId().equals(userId))
                .map(DashboardWidget::getDashboardId).distinct().forEach(history::beforeChange);
        for (WidgetLayoutDto dto : newLayout) {
            widgetRepository.findById(dto.id()).ifPresent(w -> {
                if (w.getUserId().equals(userId)) {
                    w.setPositionX(dto.x());
                    w.setPositionY(dto.y());
                    w.setWidth(dto.width());
                    w.setHeight(dto.height());
                    widgetRepository.save(w);
                }
            });
        }
    }

    public List<DashboardTemplateResponse> getTemplates(User currentUser) {
        Set<IntegrationType> available = integrationSecurityService.getAllowedIntegrationsForUser(currentUser).stream()
                .map(Integration::getType)
                .collect(Collectors.toSet());

        return templateCatalog.getTemplates().stream()
                .map(template -> DashboardTemplateResponse.builtIn(template, available))
                .toList();
    }

    @Transactional
    public DashboardResponse createFromTemplate(User currentUser, CreateFromTemplateRequest request) {
        DashboardTemplate template = templateCatalog.findById(request.templateId())
                .orElseThrow(() -> new ResourceNotFoundException("Dashboard template not found"));
        Map<IntegrationType, UUID> chosen = request.integrations() == null ? Map.of() : request.integrations();
        return createWithWidgets(currentUser, template.name(), widgetsForAvailableIntegrations(currentUser, template), chosen);
    }

    /**
     * A template can be used with only some of its integrations, so a user without one of them still gets the rest.
     * Widgets of the missing integrations are left out.
     */
    private List<WidgetExportDto> widgetsForAvailableIntegrations(User currentUser, DashboardTemplate template) {
        Set<IntegrationType> available = integrationSecurityService.getAllowedIntegrationsForUser(currentUser).stream()
                .map(Integration::getType)
                .collect(Collectors.toSet());
        List<WidgetExportDto> widgets = template.widgets().stream()
                .filter(widget -> needsNoIntegration(widget) || available.contains(widget.requiredIntegration()))
                .toList();
        if (widgets.isEmpty()) {
            throw new IllegalStateException("Add at least one of the integrations this dashboard uses first.");
        }
        return widgets;
    }

    public DashboardExportDto exportDashboard(UUID dashboardId, UUID userId) {
        Dashboard dashboard = getOwnedDashboard(dashboardId, userId);
        List<WidgetExportDto> widgetExports = widgetRepository.findAllByDashboardId(dashboardId).stream()
                .map(w -> new WidgetExportDto(
                        w.getIntegration() == null ? null : w.getIntegration().getType(),
                        w.getType(),
                        w.getPositionX(),
                        w.getPositionY(),
                        w.getWidth(),
                        w.getHeight(),
                        w.getSettings()
                ))
                .collect(Collectors.toList());

        return new DashboardExportDto(DashboardExportDto.FORMAT, DashboardExportDto.VERSION, dashboard.getName(), widgetExports);
    }

    /**
     * An import becomes a new dashboard, so the user's existing ones are left untouched. Widgets of integrations
     * the user does not have are left out, like with templates.
     */
    @Transactional
    public DashboardResponse importDashboard(User currentUser, DashboardExportDto importData, Map<IntegrationType, UUID> chosenIntegrations) {
        if (importData.format() != null && !DashboardExportDto.FORMAT.equals(importData.format())) {
            throw new IllegalStateException("This file is not a HomeLabUI dashboard.");
        }
        if (importData.widgets() == null || importData.widgets().size() > MAX_IMPORTED_WIDGETS) {
            throw new IllegalStateException("A dashboard file must contain between 1 and " + MAX_IMPORTED_WIDGETS + " widgets.");
        }
        return createFromWidgets(currentUser, importedName(importData.layoutName()), importData.widgets(), chosenIntegrations);
    }

    /**
     * Creates a dashboard for a user from exported widgets, using the user's own integrations. Widgets whose
     * integration the user does not have are left out; at least one must remain.
     */
    @Transactional
    public DashboardResponse createFromWidgets(User owner, String name, List<WidgetExportDto> widgets, Map<IntegrationType, UUID> chosenIntegrations) {
        Set<IntegrationType> available = integrationSecurityService.getAllowedIntegrationsForUser(owner).stream()
                .map(Integration::getType)
                .collect(Collectors.toSet());
        List<WidgetExportDto> usable = widgets.stream()
                .filter(widget -> widget != null && widget.type() != null)
                .filter(widget -> needsNoIntegration(widget) || available.contains(widget.requiredIntegration()))
                .map(DashboardService::withinGrid)
                .toList();
        if (usable.isEmpty()) {
            throw new IllegalStateException("Add at least one of the integrations this dashboard uses first.");
        }
        return createWithWidgets(owner, importedName(name), usable, chosenIntegrations == null ? Map.of() : chosenIntegrations);
    }

    /** Keeps imported positions and sizes on the grid, whatever the file says. */
    private static WidgetExportDto withinGrid(WidgetExportDto widget) {
        return new WidgetExportDto(widget.requiredIntegration(), widget.type(),
                Math.max(0, Math.min(widget.x(), 1000)), Math.max(0, Math.min(widget.y(), 10_000)),
                Math.max(1, Math.min(widget.width(), 200)), Math.max(1, Math.min(widget.height(), 200)),
                widget.settings());
    }

    private static String importedName(String layoutName) {
        if (layoutName == null || layoutName.isBlank()) {
            return IMPORTED_DASHBOARD_NAME;
        }
        String name = layoutName.trim();
        return name.length() > MAX_NAME_LENGTH ? name.substring(0, MAX_NAME_LENGTH) : name;
    }

    private DashboardResponse createWithWidgets(User currentUser, String name, List<WidgetExportDto> widgets,
                                                Map<IntegrationType, UUID> chosenIntegrations) {
        Map<IntegrationType, Integration> integrations = resolveIntegrations(currentUser, widgets, chosenIntegrations);
        Dashboard dashboard = saveNewDashboard(currentUser.getId(), name);

        for (WidgetExportDto widgetDto : widgets) {
            widgetRepository.save(DashboardWidget.builder()
                    .userId(currentUser.getId())
                    .dashboardId(dashboard.getId())
                    .integration(needsNoIntegration(widgetDto) ? null : integrations.get(widgetDto.requiredIntegration()))
                    .type(widgetDto.type())
                    .positionX(widgetDto.x())
                    .positionY(widgetDto.y())
                    .width(widgetDto.width())
                    .height(widgetDto.height())
                    .settings(widgetDto.settings() == null ? new HashMap<>() : new HashMap<>(widgetDto.settings()))
                    .build());
        }
        return mapToResponse(dashboard);
    }

    /** Only integrations the user may read can be matched, including one they asked for by ID. */
    private Map<IntegrationType, Integration> resolveIntegrations(User currentUser, List<WidgetExportDto> widgets,
                                                                  Map<IntegrationType, UUID> chosenIntegrations) {
        List<Integration> allowed = integrationSecurityService.getAllowedIntegrationsForUser(currentUser);
        Map<IntegrationType, Integration> resolved = new EnumMap<>(IntegrationType.class);

        for (WidgetExportDto widget : widgets) {
            if (needsNoIntegration(widget)) {
                continue;
            }
            IntegrationType type = widget.requiredIntegration();
            UUID chosen = chosenIntegrations.get(type);
            resolved.computeIfAbsent(type, ignored -> allowed.stream()
                    .filter(integration -> integration.getType() == type)
                    .filter(integration -> chosen == null || integration.getId().equals(chosen))
                    .findFirst()
                    .orElseThrow(() -> new IllegalStateException("Missing required integration or permission for type: " + type)));
        }
        return resolved;
    }
}
