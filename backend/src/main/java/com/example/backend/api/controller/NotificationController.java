package com.example.backend.api.controller;

import com.example.backend.application.dto.notifications.NotificationDtos.ChannelRequest;
import com.example.backend.application.dto.notifications.NotificationDtos.ChannelResponse;
import com.example.backend.application.dto.notifications.NotificationDtos.SettingsDto;
import com.example.backend.application.service.notifications.NotificationSender;
import com.example.backend.application.service.notifications.NotificationService;
import com.example.backend.domain.user.User;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Where and when the current user hears about problems. */
@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {
    private final NotificationService service;

    private User currentUser() {
        return (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    @GetMapping("/channels")
    public List<ChannelResponse> channels() {
        return service.channels(currentUser().getId());
    }

    @PostMapping("/channels")
    public ResponseEntity<ChannelResponse> create(@Valid @RequestBody ChannelRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(currentUser().getId(), request));
    }

    @PutMapping("/channels/{id}")
    public ChannelResponse update(@PathVariable UUID id, @Valid @RequestBody ChannelRequest request) {
        return service.update(currentUser().getId(), id, request);
    }

    @DeleteMapping("/channels/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        service.delete(currentUser().getId(), id);
        return ResponseEntity.noContent().build();
    }

    /** Sends a sample message. A failure answers 502 with the reason, e.g. "Discord answered with HTTP 401". */
    @PostMapping("/channels/{id}/test")
    public ResponseEntity<?> test(@PathVariable UUID id) {
        try {
            return ResponseEntity.ok(service.test(currentUser(), id));
        } catch (NotificationSender.SendException e) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/settings")
    public SettingsDto settings() {
        return service.settings(currentUser().getId());
    }

    @PutMapping("/settings")
    public SettingsDto saveSettings(@Valid @RequestBody SettingsDto request) {
        return service.saveSettings(currentUser().getId(), request);
    }
}
