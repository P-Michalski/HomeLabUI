package com.example.backend.api.controller;

import com.example.backend.application.dto.secrets.SecretDtos.*;
import com.example.backend.application.service.secrets.EncryptionKeyService;
import com.example.backend.application.service.secrets.SecretService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/** The Secrets page: age, expiry and rotation of integration secrets, and the encryption key. Administrators only. */
@RestController
@RequestMapping("/api/secrets")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class SecretController {
    private final SecretService secrets;
    private final EncryptionKeyService encryption;

    @GetMapping
    public List<SecretInfo> inventory() {
        return secrets.inventory();
    }

    @PutMapping("/{id}/policy")
    public SecretInfo policy(@PathVariable UUID id, @Valid @RequestBody PolicyRequest request) {
        return secrets.updatePolicy(id, request.rotationDays(), request.expiresOn());
    }

    /** Replaces the secret after checking that the service accepts the new one. */
    @PostMapping("/{id}/rotate")
    public SecretInfo rotate(@PathVariable UUID id, @Valid @RequestBody RotateRequest request) {
        return secrets.rotate(id, request.credentials(), request.expiresOn());
    }

    /** Asks the services that report it when their keys expire. */
    @PostMapping("/refresh")
    public Map<String, Integer> refresh() {
        return Map.of("updated", secrets.refreshExpiries());
    }

    @GetMapping("/encryption")
    public EncryptionStatus encryption() {
        return encryption.status();
    }

    /** Writes every stored secret again with the current encryption key. */
    @PostMapping("/encryption/reencrypt")
    public ReencryptResult reencrypt() {
        return encryption.reencrypt();
    }
}
