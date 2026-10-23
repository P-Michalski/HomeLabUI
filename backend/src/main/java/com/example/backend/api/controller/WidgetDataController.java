package com.example.backend.api.controller;

import com.example.backend.application.service.integrations.adguard.AdGuardService;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.DashboardWidgetRepository;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/widgets")
@RequiredArgsConstructor
public class WidgetDataController {
    private final DashboardWidgetRepository widgetRepository;
    private final List<IntegrationAdapter> adapters;

    private UUID getCurrentUserId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        User currentUser = (User) authentication.getPrincipal();
        return currentUser.getId();
    }

    private DashboardWidget getOwnedWidget(UUID widgetId) {
        DashboardWidget widget = widgetRepository.findById(widgetId)
                .orElseThrow(() -> new ResourceNotFoundException("Widget with ID " + widgetId + " not found"));

        if (!widget.getUserId().equals(getCurrentUserId())) {
            throw new AccessDeniedException("You do not have permission to access this widget data.");
        }

        return widget;
    }

    private IntegrationAdapter getAdapter(DashboardWidget widget) {
        return adapters.stream()
                .filter(adapter -> adapter.getSupportedType() == widget.getIntegration().getType())
                .findFirst()
                .orElseThrow(() -> new RuntimeException("No adapter found for integration type: " + widget.getIntegration().getType()));
    }

    @GetMapping("/{widgetId}/data")
    public ResponseEntity<?> getWidgetData(@PathVariable UUID widgetId) {
        DashboardWidget widget = getOwnedWidget(widgetId);

        Object data = getAdapter(widget).getWidgetData(widget, widget.getIntegration());
        return ResponseEntity.ok(data);
    }

    @PostMapping("/{widgetId}/action")
    public ResponseEntity<Void> executeWidgetAction(
            @PathVariable UUID widgetId,
            @RequestParam String action,
            @RequestBody(required = false) Map<String, Object> params) {
        DashboardWidget widget = getOwnedWidget(widgetId);

        getAdapter(widget).executeAction(widget, widget.getIntegration(), action, params);
        return ResponseEntity.ok().build();
    }
}
