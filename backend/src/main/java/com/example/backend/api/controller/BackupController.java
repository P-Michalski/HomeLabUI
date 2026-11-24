package com.example.backend.api.controller;

import com.example.backend.application.service.backup.ConfigBackupService;
import com.example.backend.application.service.backup.ConfigBackupService.Mode;
import com.example.backend.application.service.backup.ConfigBackupService.RestoreReport;
import com.example.backend.domain.user.User;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

/** Backing up and restoring the configuration. Administrators only. */
@RestController
@RequestMapping("/api/backup")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class BackupController {
    private final ConfigBackupService backups;

    /** @param passphrase encrypts the secrets into the backup; leave empty to leave them out */
    public record ExportRequest(String passphrase) {
    }

    public record RestoreRequest(@NotBlank String backup, String passphrase, @NotNull Mode mode, boolean preview) {
    }

    @PostMapping(value = "/export", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<String> export(@RequestBody ExportRequest request, @AuthenticationPrincipal User user) {
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"homelabui-backup-" + LocalDate.now() + ".json\"")
                .body(backups.export(user, request.passphrase()));
    }

    /** Restores a backup, or with preview only says what a restore would do. */
    @PostMapping("/restore")
    public RestoreReport restore(@Valid @RequestBody RestoreRequest request, @AuthenticationPrincipal User user) {
        return backups.restore(request.backup(), request.passphrase(), request.mode(), request.preview(), user);
    }
}
