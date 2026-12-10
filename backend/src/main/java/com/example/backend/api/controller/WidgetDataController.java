package com.example.backend.api.controller;

import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.live.LiveHub;
import com.example.backend.application.service.live.WidgetDataFetcher;
import java.time.Duration;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.integrations.core.CustomDataSource;
import com.example.backend.application.service.integrations.core.CustomProxyService;
import com.example.backend.application.service.integrations.core.CustomRequestResult;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.DashboardWidgetRepository;
import com.example.backend.domain.integrations.widget.WidgetType;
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
    private final CustomProxyService universalProxyService;
    private final IntegrationSecurityService integrationSecurityService;
    private final IntegrationRepository integrationRepository;
    private final AuditService auditService;
    private final WidgetDataFetcher fetcher;
    private final LiveHub liveHub;

    /** How long one answer is shared between tabs and users before the service is asked again. */
    private static final Duration SHARED_FOR = Duration.ofSeconds(10);

    private User getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        assert authentication != null;
        return (User) authentication.getPrincipal();
    }

    private DashboardWidget getOwnedWidget(UUID widgetId) {
        DashboardWidget widget = widgetRepository.findById(widgetId)
                .orElseThrow(() -> new ResourceNotFoundException("Widget with ID " + widgetId + " not found"));

        if (!widget.getUserId().equals(getCurrentUser().getId())) {
            throw new AccessDeniedException("You do not have permission to access this widget.");
        }
        if (widget.getIntegration() == null) {
            // A widget of the app itself, such as the check-in, has its own API and no integration data.
            throw new ResourceNotFoundException("Widget with ID " + widgetId + " has no integration data");
        }

        return widget;
    }

    private IntegrationAdapter getAdapter(DashboardWidget widget) {
        return adapters.stream()
                .filter(adapter -> adapter.getSupportedType() == widget.getIntegration().getType())
                .findFirst()
                .orElseThrow(() -> new RuntimeException("No adapter found for integration type: " + widget.getIntegration().getType()));
    }

    /** Answers from memory when another tab or user asked for the same data in the last few seconds. */
    @GetMapping("/{widgetId}/data")
    public ResponseEntity<?> getWidgetData(@PathVariable UUID widgetId, @RequestParam(defaultValue = "false") boolean fresh) {
        DashboardWidget widget = getOwnedWidget(widgetId);
        User currentUser = getCurrentUser();

        // Sprawdzenie uprawnień do odczytu z tej integracji
        integrationSecurityService.verifyCanRead(currentUser, widget.getIntegration().getId());
        verifyCanSendSources(currentUser, widget);

        return ResponseEntity.ok(fetcher.data(widget, fresh ? Duration.ZERO : SHARED_FOR));
    }

    /** Shows what a widget would display, before it is added to a dashboard. Nothing is saved. */
    @GetMapping("/preview")
    public ResponseEntity<?> previewWidgetData(@RequestParam UUID integrationId, @RequestParam WidgetType type,
                                               @RequestParam(required = false) String pluginWidget) {
        User currentUser = getCurrentUser();
        integrationSecurityService.verifyCanRead(currentUser, integrationId);
        if (type == WidgetType.CUSTOM) {
            throw new IllegalStateException("Custom widgets have no preview.");
        }

        Integration integration = integrationRepository.findById(integrationId)
                .orElseThrow(() -> new ResourceNotFoundException("Integration with ID " + integrationId + " not found"));
        DashboardWidget preview = DashboardWidget.builder()
                .userId(currentUser.getId())
                .integration(integration)
                .type(type)
                .settings(pluginWidget == null ? Map.of() : Map.of(com.example.backend.application.service.plugins.PluginAdapter.WIDGET_SETTING, pluginWidget))
                .build();
        return ResponseEntity.ok(getAdapter(preview).getWidgetData(preview, integration));
    }

    /**
     * What a GET to one of the integration's paths answers, for Widget Studio: it shows the fields of the answer so the
     * user can pick which one each element displays. Asks the integration's own server only (see CustomProxyService),
     * with the same right a custom widget on that integration would need. Nothing is saved.
     */
    @GetMapping("/custom/sample")
    public ResponseEntity<?> sampleCustomData(@RequestParam UUID integrationId, @RequestParam String endpoint) {
        integrationSecurityService.verifyCanRead(getCurrentUser(), integrationId);
        Integration integration = integrationRepository.findById(integrationId)
                .orElseThrow(() -> new ResourceNotFoundException("Integration with ID " + integrationId + " not found"));
        return ResponseEntity.ok(universalProxyService.fetchWidgetData(integration, endpoint));
    }

    /**
     * One request of Widget Studio's test: a data source or an action, run as it would run on the dashboard, answered
     * with the status, the time, the answer and the error, whatever happens. Reading (GET) needs the right to read the
     * integration; anything else changes the service and needs the right to run actions, and is written to the audit log.
     */
    @PostMapping("/custom/test")
    public ResponseEntity<CustomRequestResult> testCustomRequest(@RequestBody CustomTestRequest request) {
        User currentUser = getCurrentUser();
        if (request.integrationId() == null) {
            throw new IllegalArgumentException("Choose an integration first.");
        }
        String method = request.method() == null ? "GET" : request.method().trim().toUpperCase(java.util.Locale.ROOT);
        boolean reads = "GET".equals(method);
        integrationSecurityService.verifyCanRead(currentUser, request.integrationId());
        if (!reads) {
            integrationSecurityService.verifyCanExecute(currentUser, request.integrationId());
        }
        Integration integration = integrationRepository.findById(request.integrationId())
                .orElseThrow(() -> new ResourceNotFoundException("Integration with ID " + request.integrationId() + " not found"));
        CustomRequestResult result = universalProxyService.request(integration, method, request.endpoint(), request.body());
        if (!reads) {
            auditService.record(AuditAction.WIDGET_ACTION, result.ok(), integration.getName(),
                    "studio test " + method + " " + request.endpoint() + (result.ok() ? "" : " | " + result.error()));
            liveHub.afterAction(integration.getId());
        }
        return ResponseEntity.ok(result);
    }

    /** A widget whose data sources send POST requests changes the service on every refresh: that needs the execute right. */
    private void verifyCanSendSources(User user, DashboardWidget widget) {
        if (widget.getType() == WidgetType.CUSTOM && CustomDataSource.anyWrites(widget.getSettings())) {
            integrationSecurityService.verifyCanExecute(user, widget.getIntegration().getId());
        }
    }

    public record CustomTestRequest(UUID integrationId, String method, String endpoint, Object body) {
    }

    @GetMapping("/{widgetId}/options")
    public ResponseEntity<List<WidgetOptionDto>> getWidgetOptions(@PathVariable UUID widgetId) {
        DashboardWidget widget = getOwnedWidget(widgetId);
        integrationSecurityService.verifyCanRead(getCurrentUser(), widget.getIntegration().getId());
        return ResponseEntity.ok(getAdapter(widget).getWidgetOptions(widget, widget.getIntegration()));
    }

    @PostMapping("/{widgetId}/action")
    public ResponseEntity<Void> executeWidgetAction(
            @PathVariable UUID widgetId,
            @RequestParam(required = false) String action,
            @RequestBody(required = false) Map<String, Object> params) {

        DashboardWidget widget = getOwnedWidget(widgetId);
        User currentUser = getCurrentUser();

        // Sprawdzenie uprawnień do wykonywania akcji w tej integracji
        integrationSecurityService.verifyCanExecute(currentUser, widget.getIntegration().getId());

        String target = widget.getIntegration().getName();
        String details;
        if (widget.getType() == WidgetType.CUSTOM) {
            details = "custom " + (params == null ? null : params.getOrDefault("actionMethod", "POST") + " " + params.get("actionEndpoint"));
        } else {
            // Custom payloads may hold anything, so only built-in actions have their parameters written down.
            details = widget.getType() + " " + action + (params == null || params.isEmpty() ? "" : " " + params);
        }
        try {
            runAction(widget, action, params);
        } catch (RuntimeException e) {
            auditService.record(AuditAction.WIDGET_ACTION, false, target, details + " | " + e.getMessage());
            throw e;
        }
        auditService.record(AuditAction.WIDGET_ACTION, true, target, details);
        // The service has changed: widgets of this integration are fetched again instead of answered from memory.
        liveHub.afterAction(widget.getIntegration().getId());
        return ResponseEntity.ok().build();
    }

    private void runAction(DashboardWidget widget, String action, Map<String, Object> params) {
        if (widget.getType() == WidgetType.CUSTOM) {
            if (params == null || !params.containsKey("actionEndpoint")) {
                throw new IllegalArgumentException("Universal action requires 'actionEndpoint' in params.");
            }

            String endpoint = (String) params.get("actionEndpoint");
            String method = (String) params.getOrDefault("actionMethod", "POST");

            @SuppressWarnings("unchecked")
            Map<String, Object> payload = (Map<String, Object>) params.get("actionPayload");

            universalProxyService.executeWidgetAction(widget.getIntegration(), endpoint, method, payload);
            return;
        }

        getAdapter(widget).executeAction(widget, widget.getIntegration(), action, params);
    }
}