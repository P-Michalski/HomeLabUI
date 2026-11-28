package com.example.backend.api.controller;

import com.example.backend.application.dto.mail.MailSettingsDtos.MailSettingsRequest;
import com.example.backend.application.dto.mail.MailSettingsDtos.MailSettingsResponse;
import com.example.backend.application.dto.mail.MailSettingsDtos.MailTestRequest;
import com.example.backend.application.service.mail.MailSettingsService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

/** The outgoing e-mail server (SMTP), set by an administrator under Notifications. */
@RestController
@RequestMapping("/api/mail-settings")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class MailSettingsController {
    private final MailSettingsService mail;

    @GetMapping
    public MailSettingsResponse get() {
        return mail.settings();
    }

    @PutMapping
    public MailSettingsResponse update(@Valid @RequestBody MailSettingsRequest request, Authentication authentication) {
        return mail.update(request, authentication.getName());
    }

    /** Sends a test message with the saved settings. A failure answers 502 with the server's reason. */
    @PostMapping("/test")
    public ResponseEntity<Map<String, String>> test(@Valid @RequestBody MailTestRequest request) {
        try {
            mail.sendTest(request.to().trim());
            return ResponseEntity.ok(Map.of("message", "Sent"));
        } catch (MailSettingsService.MailException e) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of("message", e.getMessage()));
        }
    }
}
