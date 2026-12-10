package com.example.backend.api.controller;

import com.example.backend.application.dto.integrations.widget.WidgetDesignDtos.WidgetDesignRequest;
import com.example.backend.application.dto.integrations.widget.WidgetDesignDtos.WidgetDesignResponse;
import com.example.backend.application.dto.integrations.widget.WidgetDesignDtos.WidgetDesignSummary;
import com.example.backend.application.service.integrations.WidgetDesignService;
import com.example.backend.domain.user.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** Widget Studio's library: the user's drafts and the designs shared on this HomeLabUI. */
@RestController
@RequestMapping("/api/widget-designs")
@RequiredArgsConstructor
public class WidgetDesignController {
    private final WidgetDesignService service;

    private User currentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        assert authentication != null;
        return (User) authentication.getPrincipal();
    }

    @GetMapping
    public List<WidgetDesignSummary> list() {
        return service.list(currentUser());
    }

    @GetMapping("/{id}")
    public WidgetDesignResponse get(@PathVariable UUID id) {
        return service.get(currentUser(), id);
    }

    @PostMapping
    public WidgetDesignResponse create(@Valid @RequestBody WidgetDesignRequest request) {
        return service.create(currentUser(), request);
    }

    @PutMapping("/{id}")
    public WidgetDesignResponse update(@PathVariable UUID id, @Valid @RequestBody WidgetDesignRequest request) {
        return service.update(currentUser(), id, request);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        service.delete(currentUser(), id);
        return ResponseEntity.noContent().build();
    }
}
