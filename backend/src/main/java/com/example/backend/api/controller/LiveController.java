package com.example.backend.api.controller;

import com.example.backend.application.service.live.LiveHub;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.security.service.CurrentSession;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Live updates for open tabs: one Server-Sent Events stream per tab, and the list of widgets it shows. */
@RestController
@RequestMapping("/api/live")
@RequiredArgsConstructor
public class LiveController {
    private final LiveHub hub;

    private static User currentUser() {
        return (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    @GetMapping(produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter stream() {
        return hub.open(currentUser(), CurrentSession.id());
    }

    public record WatchRequest(@NotNull List<UUID> widgetIds) {
    }

    @PutMapping("/{streamId}/widgets")
    public Map<String, Set<UUID>> watch(@PathVariable UUID streamId, @RequestBody WatchRequest request) {
        return Map.of("widgetIds", hub.watch(currentUser(), streamId, request.widgetIds() == null ? List.of() : request.widgetIds()));
    }

    /** How much the shared refresh saves; read by the performance measurements. */
    @GetMapping("/stats")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> stats() {
        return hub.counters();
    }
}
