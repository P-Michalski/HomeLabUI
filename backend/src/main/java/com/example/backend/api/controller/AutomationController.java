package com.example.backend.api.controller;

import com.example.backend.application.dto.automations.AutomationDtos.AutomationRequest;
import com.example.backend.application.dto.automations.AutomationDtos.AutomationResponse;
import com.example.backend.application.dto.automations.AutomationDtos.RunResponse;
import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.application.service.automations.AutomationActions;
import com.example.backend.application.service.automations.AutomationService;
import com.example.backend.domain.automations.AutomationActionType;
import com.example.backend.domain.user.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/** Each user's automations. Actions on integrations need the execute permission for them. */
@RestController
@RequestMapping("/api/automations")
@RequiredArgsConstructor
public class AutomationController {
    private final AutomationService service;
    private final AutomationActions actions;

    private static User currentUser() {
        return (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    @GetMapping
    public List<AutomationResponse> list() {
        return service.list(currentUser());
    }

    @PostMapping
    public AutomationResponse create(@Valid @RequestBody AutomationRequest request) {
        return service.save(currentUser(), null, request);
    }

    @PutMapping("/{id}")
    public AutomationResponse update(@PathVariable UUID id, @Valid @RequestBody AutomationRequest request) {
        return service.save(currentUser(), id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        service.delete(currentUser(), id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/run")
    public RunResponse runNow(@PathVariable UUID id) {
        return service.runNow(currentUser(), id);
    }

    @GetMapping("/{id}/runs")
    public List<RunResponse> runs(@PathVariable UUID id) {
        return service.history(currentUser(), id);
    }

    /** What an action can act on: VMs, devices, containers or Home Assistant automations of one integration. */
    @GetMapping("/targets")
    public List<WidgetOptionDto> targets(@RequestParam AutomationActionType type, @RequestParam UUID integrationId) {
        return actions.targets(currentUser(), type, integrationId);
    }
}
