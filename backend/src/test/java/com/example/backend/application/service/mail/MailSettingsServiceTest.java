package com.example.backend.application.service.mail;

import com.example.backend.application.dto.mail.MailSettingsDtos.MailSettingsRequest;
import com.example.backend.application.dto.mail.MailSettingsDtos.MailSettingsResponse;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.mail.MailSecurity;
import com.example.backend.domain.mail.MailSettings;
import com.example.backend.domain.mail.MailSettingsRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSenderImpl;

import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class MailSettingsServiceTest {
    private MailSettingsRepository repository;
    private MailSettingsService service;
    private MailSettings stored;

    @BeforeEach
    void setUp() {
        repository = mock(MailSettingsRepository.class);
        service = new MailSettingsService(repository, mock(AuditService.class));
        stored = null;
        when(repository.findById(MailSettings.SINGLE_ID)).thenAnswer(call -> Optional.ofNullable(stored));
        when(repository.save(any(MailSettings.class))).thenAnswer(call -> stored = call.getArgument(0));
    }

    private static MailSettingsRequest request(boolean enabled, String password) {
        return new MailSettingsRequest(enabled, "smtp.example.com", 465, MailSecurity.SSL, "me", password,
                "homelab@example.com", "HomeLab");
    }

    @Test
    void withoutSettingsNothingIsSent() {
        assertFalse(service.available());
        assertTrue(service.sender().isEmpty());
    }

    @Test
    void thePasswordIsNeverShownAndKeptWhenNotGiven() {
        service.update(request(true, "secret"), "admin");
        MailSettingsResponse response = service.update(request(true, null), "admin");

        assertTrue(response.passwordSet());
        assertEquals("secret", stored.getPassword());
        assertTrue(service.update(request(true, ""), "admin").passwordSet() == false);
    }

    @Test
    void theSenderFollowsTheSettings() {
        service.update(request(true, "secret"), "admin");

        MailSettingsService.ConfiguredSender configured = service.sender().orElseThrow();
        JavaMailSenderImpl sender = (JavaMailSenderImpl) configured.sender();
        assertEquals("smtp.example.com", sender.getHost());
        assertEquals(465, sender.getPort());
        assertEquals("smtps", sender.getProtocol());
        assertEquals("me", sender.getUsername());
        assertEquals("homelab@example.com", configured.from().getAddress());
        assertEquals("HomeLab", configured.from().getPersonal());
    }

    @Test
    void switchingOnNeedsAServerAndASender() {
        assertThrows(IllegalStateException.class, () -> service.update(
                new MailSettingsRequest(true, " ", 587, MailSecurity.STARTTLS, null, null, "a@example.com", null), "admin"));
        // Switched off, incomplete settings may be saved.
        service.update(new MailSettingsRequest(false, null, 587, MailSecurity.STARTTLS, null, null, null, null), "admin");
        assertFalse(service.available());
    }
}
