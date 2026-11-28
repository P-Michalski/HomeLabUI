package com.example.backend.api.controller;

import com.example.backend.application.dto.integrations.widget.export.DashboardImportRequest;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.integrations.BoardSharingService;
import com.example.backend.domain.audit.AuditAction;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import com.example.backend.application.dto.integrations.widget.DashboardRequest;
import com.example.backend.application.dto.integrations.widget.DashboardResponse;
import com.example.backend.application.dto.integrations.widget.DashboardWidgetRequest;
import com.example.backend.application.dto.integrations.widget.DashboardWidgetResponse;
import com.example.backend.application.dto.integrations.widget.WidgetLayoutDto;
import com.example.backend.application.dto.integrations.widget.export.CreateFromTemplateRequest;
import com.example.backend.application.dto.integrations.widget.export.DashboardExportDto;
import com.example.backend.application.dto.integrations.widget.export.DashboardTemplateResponse;
import com.example.backend.application.service.integrations.DashboardService;
import com.example.backend.domain.user.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/dashboard")
@RequiredArgsConstructor
public class DashboardController {
    private final DashboardService dashboardService;
    private final BoardSharingService sharingService;
    private final AuditService audit;
    private final com.example.backend.application.service.integrations.BoardHistoryService history;

    private User getCurrentUser() {
        return (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    @GetMapping("/boards")
    public ResponseEntity<List<DashboardResponse>> getDashboards() {
        return ResponseEntity.ok(dashboardService.getDashboards(getCurrentUser().getId()));
    }

    @PostMapping("/boards")
    public ResponseEntity<DashboardResponse> createDashboard(@Valid @RequestBody DashboardRequest request) {
        return ResponseEntity.ok(dashboardService.createDashboard(getCurrentUser().getId(), request));
    }

    @PutMapping("/boards/{id}")
    public ResponseEntity<DashboardResponse> renameDashboard(@PathVariable UUID id, @Valid @RequestBody DashboardRequest request) {
        return ResponseEntity.ok(dashboardService.renameDashboard(id, getCurrentUser().getId(), request));
    }

    /** A PrimeIcons name ("pi-server"), checked so that only an icon class can reach the page; null clears it. */
    public record BoardIconRequest(@jakarta.validation.constraints.Pattern(regexp = "pi-[a-z0-9-]{1,36}") String icon) {
    }

    @PutMapping("/boards/{id}/icon")
    public ResponseEntity<DashboardResponse> setBoardIcon(@PathVariable UUID id, @Valid @RequestBody BoardIconRequest request) {
        return ResponseEntity.ok(dashboardService.setIcon(id, getCurrentUser().getId(), request.icon()));
    }

    @DeleteMapping("/boards/{id}")
    public ResponseEntity<Void> deleteDashboard(@PathVariable UUID id) {
        dashboardService.deleteDashboard(id, getCurrentUser().getId());
        return ResponseEntity.noContent().build();
    }

    /** Earlier states of the board, newest first. */
    @GetMapping("/boards/{id}/versions")
    public List<com.example.backend.application.service.integrations.BoardHistoryService.VersionInfo> versions(@PathVariable UUID id) {
        return history.list(id, getCurrentUser().getId());
    }

    /** Puts the board back as it was; its current state is kept as a version first. */
    @PostMapping("/boards/{id}/versions/{versionId}/restore")
    public com.example.backend.application.service.integrations.BoardHistoryService.RestoreResult restoreVersion(@PathVariable UUID id, @PathVariable UUID versionId) {
        return history.restore(id, versionId, getCurrentUser().getId());
    }

    @GetMapping("/boards/{id}/widgets")
    public ResponseEntity<List<DashboardWidgetResponse>> getDashboardWidgets(@PathVariable UUID id) {
        return ResponseEntity.ok(dashboardService.getDashboardWidgets(id, getCurrentUser().getId()));
    }

    @GetMapping("/templates")
    public ResponseEntity<List<DashboardTemplateResponse>> getTemplates() {
        return ResponseEntity.ok(sharingService.templates(getCurrentUser()));
    }

    @PostMapping("/boards/from-template")
    public ResponseEntity<DashboardResponse> createFromTemplate(@Valid @RequestBody CreateFromTemplateRequest request) {
        return ResponseEntity.ok(sharingService.createFromTemplate(getCurrentUser(), request));
    }

    @PostMapping("/widgets")
    public ResponseEntity<DashboardWidgetResponse> addWidget(@Valid @RequestBody DashboardWidgetRequest request) {
        return ResponseEntity.ok(dashboardService.addWidget(getCurrentUser(), request));
    }

    @DeleteMapping("/widgets/{id}")
    public ResponseEntity<Void> removeWidget(@PathVariable UUID id) {
        dashboardService.removeWidget(id, getCurrentUser().getId());
        return ResponseEntity.noContent().build();
    }

    @PutMapping("/widgets/{id}/settings")
    public ResponseEntity<Void> updateWidgetSettings(
            @PathVariable UUID id,
            @RequestBody Map<String, Object> settings) {
        dashboardService.updateWidgetSettings(id, getCurrentUser().getId(), settings);
        return ResponseEntity.ok().build();
    }

    @PutMapping("/layout")
    public ResponseEntity<Void> saveLayout(@RequestBody List<WidgetLayoutDto> newLayout) {
        dashboardService.saveLayout(newLayout, getCurrentUser().getId());
        return ResponseEntity.ok().build();
    }

    @GetMapping("/boards/{id}/export")
    public ResponseEntity<DashboardExportDto> exportDashboard(@PathVariable UUID id) {
        return ResponseEntity.ok(dashboardService.exportDashboard(id, getCurrentUser().getId()));
    }

    /** Takes an exported file as it is, optionally with "integrations" choosing one integration per type. */
    @PostMapping("/boards/import")
    public ResponseEntity<DashboardResponse> importDashboard(@RequestBody DashboardImportRequest request) {
        DashboardResponse created = dashboardService.importDashboard(getCurrentUser(), request.board(), request.integrations());
        audit.record(AuditAction.BOARD_IMPORTED, true, created.name(), null);
        return ResponseEntity.ok(created);
    }

    public record SaveTemplateRequest(@Size(max = 60) String name, @Size(max = 300) String description, boolean shared) {
    }

    @PostMapping("/boards/{id}/template")
    public ResponseEntity<DashboardTemplateResponse> saveAsTemplate(@PathVariable UUID id, @Valid @RequestBody SaveTemplateRequest request) {
        return ResponseEntity.ok(sharingService.saveAsTemplate(getCurrentUser(), id, request.name(), request.description(), request.shared()));
    }

    @DeleteMapping("/templates/{id}")
    public ResponseEntity<Void> deleteTemplate(@PathVariable String id) {
        sharingService.deleteTemplate(getCurrentUser(), id);
        return ResponseEntity.noContent().build();
    }

    public record CopyToUserRequest(@NotNull UUID userId) {
    }

    /** Administrators only: gives another user a copy of this dashboard. */
    @PostMapping("/boards/{id}/copy")
    public ResponseEntity<DashboardResponse> copyToUser(@PathVariable UUID id, @Valid @RequestBody CopyToUserRequest request) {
        DashboardResponse copy = sharingService.copyToUser(getCurrentUser(), id, request.userId());
        audit.record(AuditAction.BOARD_COPIED_TO_USER, true, copy.name(), "to user " + request.userId());
        return ResponseEntity.ok(copy);
    }
}
