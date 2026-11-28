package com.example.backend.api.controller;

import com.example.backend.application.service.discovery.DiscoveryService;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/** Finding services in the homelab's network, for adding them as integrations. Administrators only. */
@RestController
@RequestMapping("/api/discovery")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
@Validated
public class DiscoveryController {
    private final DiscoveryService discovery;

    public record ScanRequest(@NotBlank @Size(max = 64) String target, List<Integer> extraPorts) {
    }

    /** Networks worth scanning, to fill in the form. */
    @GetMapping("/networks")
    public List<String> networks() {
        return discovery.suggestedNetworks();
    }

    @PostMapping("/scans")
    public DiscoveryService.ScanView start(@RequestBody @jakarta.validation.Valid ScanRequest request) {
        return discovery.start(request.target(), request.extraPorts());
    }

    @GetMapping("/scans/{id}")
    public DiscoveryService.ScanView get(@PathVariable UUID id) {
        return discovery.get(id);
    }

    @DeleteMapping("/scans/{id}")
    public DiscoveryService.ScanView cancel(@PathVariable UUID id) {
        return discovery.cancel(id);
    }
}
