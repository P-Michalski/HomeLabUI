package com.example.backend.application.service.integrations;

import com.example.backend.application.dto.integrations.widget.DashboardWidgetRequest;
import com.example.backend.application.dto.integrations.widget.DashboardWidgetResponse;
import com.example.backend.application.dto.integrations.widget.WidgetLayoutDto;
import com.example.backend.application.dto.integrations.widget.export.DashboardExportDto;
import com.example.backend.application.dto.integrations.widget.export.WidgetExportDto;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.DashboardWidgetRepository;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class DashboardService {
    private final DashboardWidgetRepository widgetRepository;
    private final IntegrationService integrationService;
    private final IntegrationSecurityService integrationSecurityService;

    private DashboardWidgetResponse mapToResponse(DashboardWidget widget) {
        return new DashboardWidgetResponse(
                widget.getId(),
                widget.getIntegration().getId(),
                widget.getType(),
                widget.getPositionX(),
                widget.getPositionY(),
                widget.getWidth(),
                widget.getHeight(),
                widget.getSettings()
        );
    }

    public List<DashboardWidgetResponse> getUserDashboard(UUID id) {
        return widgetRepository.findAllByUserId(id).stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public DashboardWidgetResponse addWidget(User currentUser, DashboardWidgetRequest request) {
        integrationSecurityService.verifyCanRead(currentUser, request.integrationId());

        Integration integration = integrationService.getIntegrationEntityById(request.integrationId());

        DashboardWidget widget = DashboardWidget.builder()
                .userId(currentUser.getId())
                .integration(integration)
                .type(request.type())
                .positionX(request.positionX())
                .positionY(request.positionY())
                .width(request.width())
                .height(request.height())
                .settings(request.settings())
                .build();

        DashboardWidget saved = widgetRepository.save(widget);
        return mapToResponse(saved);
    }

    @Transactional
    public void removeWidget(UUID widgetId, UUID userId) {
        DashboardWidget widget = widgetRepository.findById(widgetId)
                .orElseThrow(() -> new ResourceNotFoundException("Widget not found"));

        if (!widget.getUserId().equals(userId)) {
            throw new AccessDeniedException("You cannot delete a widget that does not belong to you.");
        }

        widgetRepository.delete(widget);
    }

    @Transactional
    public void updateWidgetSettings(UUID widgetId, UUID userId, Map<String, Object> settings) {
        DashboardWidget widget = widgetRepository.findById(widgetId)
                .orElseThrow(() -> new ResourceNotFoundException("Widget not found"));

        if (!widget.getUserId().equals(userId)) {
            throw new AccessDeniedException("You cannot change a widget that does not belong to you.");
        }

        widget.setSettings(settings);
        widgetRepository.save(widget);
    }

    @Transactional
    public void saveLayout(List<WidgetLayoutDto> newLayout, UUID userId) {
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

    public DashboardExportDto exportDashboard(UUID userId) {
        List<WidgetExportDto> widgetExports = widgetRepository.findAllByUserId(userId).stream()
                .map(w -> new WidgetExportDto(
                        w.getIntegration().getType(),
                        w.getType(),
                        w.getPositionX(),
                        w.getPositionY(),
                        w.getWidth(),
                        w.getHeight(),
                        w.getSettings()
                ))
                .collect(Collectors.toList());

        return new DashboardExportDto("My Custom Layout", widgetExports);
    }

    @Transactional
    public void importDashboard(User currentUser, DashboardExportDto importData) {
        List<Integration> allowedIntegrations = integrationSecurityService.getAllowedIntegrationsForUser(currentUser);

        for (WidgetExportDto widgetDto : importData.widgets()) {
            boolean hasRequiredIntegration = allowedIntegrations.stream()
                    .anyMatch(integration -> integration.getType() == widgetDto.requiredIntegration());

            if (!hasRequiredIntegration) {
                throw new IllegalStateException("Missing required integration or permission for type: " + widgetDto.requiredIntegration());
            }
        }

        List<DashboardWidget> currentWidgets = widgetRepository.findAllByUserId(currentUser.getId());
        widgetRepository.deleteAll(currentWidgets);

        for (WidgetExportDto widgetDto : importData.widgets()) {
            Integration matchedIntegration = allowedIntegrations.stream()
                    .filter(i -> i.getType() == widgetDto.requiredIntegration())
                    .findFirst()
                    .orElseThrow();

            DashboardWidget newWidget = DashboardWidget.builder()
                    .userId(currentUser.getId())
                    .integration(matchedIntegration)
                    .type(widgetDto.type())
                    .positionX(widgetDto.x())
                    .positionY(widgetDto.y())
                    .width(widgetDto.width())
                    .height(widgetDto.height())
                    .settings(widgetDto.settings())
                    .build();

            widgetRepository.save(newWidget);
        }
    }
}
