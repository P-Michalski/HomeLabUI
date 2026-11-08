package com.example.backend.api.controller;

import com.example.backend.application.dto.integrations.IntegrationDetailsResponse;
import com.example.backend.application.dto.integrations.IntegrationRequest;
import com.example.backend.application.dto.integrations.IntegrationResponse;
import com.example.backend.application.service.integrations.IntegrationService;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.user.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/integrations")
@RequiredArgsConstructor
public class IntegrationController {
    private final IntegrationService integrationService;

    private User getCurrentUser() {
        return (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    @PostMapping("/test")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> testConnection(@Valid @RequestBody IntegrationRequest request) {
        integrationService.testConnection(request);
        return ResponseEntity.ok().build();
    }

    @PostMapping("/{id}/test")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> testExistingConnection(
            @PathVariable UUID id,
            @Valid @RequestBody IntegrationRequest request) {
        integrationService.testExistingConnection(id, request);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<IntegrationDetailsResponse> getIntegrationDetails(@PathVariable UUID id) {
        return ResponseEntity.ok(integrationService.getIntegrationDetails(id));
    }

    @GetMapping
    public ResponseEntity<List<IntegrationResponse>> getAllowedIntegrations() {
        return ResponseEntity.ok(integrationService.getAllowedIntegrations(getCurrentUser()));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<IntegrationResponse> createIntegration(@Valid @RequestBody IntegrationRequest request) {
        return ResponseEntity.ok(integrationService.createIntegration(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<IntegrationResponse> updateIntegration(
            @PathVariable UUID id,
            @Valid @RequestBody IntegrationRequest request) {
        return ResponseEntity.ok(integrationService.updateIntegration(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteIntegration(@PathVariable UUID id) {
        integrationService.deleteIntegration(id);
        return ResponseEntity.noContent().build();
    }
}
