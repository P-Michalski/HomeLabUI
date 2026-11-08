package com.example.backend.api.controller;

import com.example.backend.application.dto.integrations.widget.DashboardWidgetRequest;
import com.example.backend.application.dto.integrations.widget.DashboardWidgetResponse;
import com.example.backend.application.dto.integrations.widget.WidgetLayoutDto;
import com.example.backend.application.dto.integrations.widget.export.DashboardExportDto;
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

    private User getCurrentUser() {
        return (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    @GetMapping
    public ResponseEntity<List<DashboardWidgetResponse>> getMyDashboard() {
        return ResponseEntity.ok(dashboardService.getUserDashboard(getCurrentUser().getId()));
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

    @GetMapping("/export")
    public ResponseEntity<DashboardExportDto> exportDashboard() {
        return ResponseEntity.ok(dashboardService.exportDashboard(getCurrentUser().getId()));
    }

    @PostMapping("/import")
    public ResponseEntity<Void> importDashboard(@RequestBody DashboardExportDto importData) {
        dashboardService.importDashboard(getCurrentUser(), importData);
        return ResponseEntity.ok().build();
    }
}
