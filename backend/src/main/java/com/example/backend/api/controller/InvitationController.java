package com.example.backend.api.controller;

import com.example.backend.application.dto.user.admin.AdminUserDtos;
import com.example.backend.application.service.InvitationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** The administrator's invitation links. Using one is in AuthController, which needs no sign-in. */
@RestController
@RequestMapping("/api/invitations")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class InvitationController {
    private final InvitationService invitations;

    @GetMapping
    public List<AdminUserDtos.InvitationResponse> list() {
        return invitations.list();
    }

    /** The link is in the answer only this once. */
    @PostMapping
    public AdminUserDtos.CreatedInvitation create(@Valid @RequestBody AdminUserDtos.CreateInvitationRequest request,
                                                  Authentication authentication) {
        return invitations.create(request.email(), request.role(), request.validDays(), authentication.getName());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> revoke(@PathVariable UUID id) {
        invitations.revoke(id);
        return ResponseEntity.noContent().build();
    }
}
