package com.example.backend.api.controller;

import com.example.backend.application.dto.audit.AuditEventResponse;
import com.example.backend.application.dto.auth.SessionResponse;
import com.example.backend.application.dto.auth.PasskeyDtos;
import com.example.backend.application.service.PasskeyService;
import com.example.backend.application.service.RefreshTokenService;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.live.LiveHub;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.security.service.CurrentSession;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The signed-in user's devices and recent security events. */
@RestController
@RequestMapping("/api/users/me")
@RequiredArgsConstructor
public class AccountSecurityController {
    private final RefreshTokenService sessions;
    private final AuditService audit;
    private final LiveHub liveHub;
    private final PasskeyService passkeyService;

    private static User currentUser() {
        return (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
    }

    @GetMapping("/sessions")
    public List<SessionResponse> sessions() {
        UUID current = CurrentSession.id();
        return sessions.sessionsOf(currentUser().getId()).stream().map(session -> SessionResponse.from(session, current)).toList();
    }

    /** Signs one device out. Its access token stops working on its next request. */
    @DeleteMapping("/sessions/{id}")
    public ResponseEntity<Void> endSession(@PathVariable UUID id) {
        if (!sessions.endSession(currentUser().getId(), id)) {
            return ResponseEntity.notFound().build();
        }
        audit.record(AuditAction.SESSION_ENDED, true, null, id.equals(CurrentSession.id()) ? "this device" : null);
        liveHub.closeEndedSessions(currentUser().getId());
        return ResponseEntity.noContent().build();
    }

    /** Signs out every device except this one. */
    @DeleteMapping("/sessions")
    public Map<String, Integer> endOtherSessions() {
        int ended = sessions.endOtherSessions(currentUser().getId(), CurrentSession.id());
        audit.record(AuditAction.OTHER_SESSIONS_ENDED, true, null, ended + " sessions");
        liveHub.closeEndedSessions(currentUser().getId());
        return Map.of("ended", ended);
    }

    @GetMapping("/passkeys")
    public List<PasskeyDtos.PasskeyInfo> passkeys() {
        return passkeyService.list(currentUser().getId());
    }

    /** Starts adding a passkey or a security key (YubiKey): the options for navigator.credentials.create. */
    @PostMapping("/passkeys/options")
    public PasskeyDtos.CreationOptions passkeyOptions(@RequestBody(required = false) PasskeyDtos.OptionsRequest request) {
        return passkeyService.registrationOptions(currentUser(), request != null && Boolean.TRUE.equals(request.securityKey()));
    }

    @PostMapping("/passkeys")
    public PasskeyDtos.PasskeyInfo addPasskey(@Valid @RequestBody PasskeyDtos.RegisterRequest request) {
        return passkeyService.register(currentUser(), request.name(), request.credential());
    }

    @PutMapping("/passkeys/{id}")
    public PasskeyDtos.PasskeyInfo renamePasskey(@PathVariable UUID id, @Valid @RequestBody PasskeyDtos.RenameRequest request) {
        return passkeyService.rename(currentUser(), id, request.name());
    }

    @DeleteMapping("/passkeys/{id}")
    public ResponseEntity<Void> deletePasskey(@PathVariable UUID id) {
        passkeyService.delete(currentUser(), id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/security-events")
    public List<AuditEventResponse> securityEvents(@RequestParam(defaultValue = "20") int limit) {
        return audit.securityEventsOf(currentUser().getId(), limit);
    }
}
