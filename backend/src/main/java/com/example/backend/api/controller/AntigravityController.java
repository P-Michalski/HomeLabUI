package com.example.backend.api.controller;

import com.example.backend.application.dto.integrations.antigravity.AntigravityDtos.LocalProjectCreated;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.integrations.antigravity.AntigravityService;
import com.example.backend.application.service.live.LiveHub;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.DashboardWidgetRepository;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/**
 * Connecting a computer for local Antigravity tasks. Unlike widget actions this returns something: the environment
 * key, which the Gemini API shows only once and the worker on that computer needs. The app does not keep it.
 */
@RestController
@RequestMapping("/api/antigravity")
@RequiredArgsConstructor
public class AntigravityController {
    private final DashboardWidgetRepository widgetRepository;
    private final IntegrationSecurityService integrationSecurityService;
    private final AntigravityService antigravityService;
    private final AuditService auditService;
    private final LiveHub liveHub;

    public record LocalProjectRequest(String name, String path) {
    }

    @PostMapping("/widgets/{widgetId}/local-projects")
    public ResponseEntity<LocalProjectCreated> createLocalProject(@PathVariable UUID widgetId, @RequestBody LocalProjectRequest request) {
        User user = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        DashboardWidget widget = widgetRepository.findById(widgetId)
                .orElseThrow(() -> new ResourceNotFoundException("Widget with ID " + widgetId + " not found"));
        if (!widget.getUserId().equals(user.getId())) {
            throw new AccessDeniedException("You do not have permission to access this widget.");
        }
        if (widget.getIntegration().getType() != IntegrationType.ANTIGRAVITY) {
            throw new IllegalStateException("This widget does not belong to a Google Antigravity integration.");
        }
        integrationSecurityService.verifyCanExecute(user, widget.getIntegration().getId());

        String target = widget.getIntegration().getName();
        String details = "Antigravity local project " + (request == null ? null : request.name());
        LocalProjectCreated created;
        try {
            created = antigravityService.createLocalProject(widget.getIntegration(), request == null ? null : request.name(),
                    request == null ? null : request.path());
        } catch (RuntimeException e) {
            auditService.record(AuditAction.WIDGET_ACTION, false, target, details + " | " + e.getMessage());
            throw e;
        }
        auditService.record(AuditAction.WIDGET_ACTION, true, target, details + " (" + created.environmentId() + ")");
        liveHub.afterAction(widget.getIntegration().getId());
        return ResponseEntity.ok(created);
    }
}
