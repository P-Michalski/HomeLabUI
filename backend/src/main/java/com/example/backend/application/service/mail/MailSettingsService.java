package com.example.backend.application.service.mail;

import com.example.backend.application.dto.mail.MailSettingsDtos.MailSettingsRequest;
import com.example.backend.application.dto.mail.MailSettingsDtos.MailSettingsResponse;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.mail.MailSecurity;
import com.example.backend.domain.mail.MailSettings;
import com.example.backend.domain.mail.MailSettingsRepository;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZonedDateTime;
import java.util.Optional;
import java.util.Properties;

/**
 * The outgoing e-mail server as an administrator set it in the app. Password-reset links, account set-up links,
 * invitations and e-mail notifications all go through {@link #sender()}; while e-mail is not set up, nothing is sent
 * and the app shows the links for copying instead.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class MailSettingsService {
    private static final int TIMEOUT_MS = 10_000;

    private final MailSettingsRepository repository;
    private final AuditService audit;

    /** A mail sender built from the stored settings, with the sender address to put in "From". */
    public record ConfiguredSender(JavaMailSender sender, InternetAddress from) {
        /** Starts a message with the sender address already set. */
        public MimeMessageHelper start(MimeMessage message, boolean multipart) throws MessagingException {
            MimeMessageHelper helper = new MimeMessageHelper(message, multipart, "UTF-8");
            helper.setFrom(from);
            return helper;
        }
    }

    /** Thrown when a message could not be sent; the message is safe to show to an administrator. */
    public static class MailException extends RuntimeException {
        public MailException(String message) {
            super(message);
        }
    }

    @Transactional(readOnly = true)
    public MailSettingsResponse settings() {
        return toResponse(stored());
    }

    /** Whether e-mail is set up and switched on. */
    @Transactional(readOnly = true)
    public boolean available() {
        return stored().usable();
    }

    @Transactional
    public MailSettingsResponse update(MailSettingsRequest request, String adminUsername) {
        MailSettings settings = stored();
        String host = trimToNull(request.host());
        String from = trimToNull(request.fromAddress());
        if (request.enabled() && (host == null || from == null)) {
            throw new IllegalStateException("The server address and the sender address are needed to switch e-mail on.");
        }
        settings.setEnabled(request.enabled());
        settings.setHost(host);
        settings.setPort(request.port());
        settings.setSecurity(request.security() == null ? MailSecurity.STARTTLS : request.security());
        settings.setUsername(trimToNull(request.username()));
        if (request.password() != null) {
            settings.setPassword(request.password().isEmpty() ? null : request.password());
        }
        settings.setFromAddress(from);
        settings.setFromName(trimToNull(request.fromName()));
        settings.setUpdatedAt(ZonedDateTime.now());
        settings.setUpdatedBy(adminUsername);
        MailSettings saved = repository.save(settings);
        audit.record(AuditAction.MAIL_SETTINGS_CHANGED, true, host,
                (saved.isEnabled() ? "on" : "off") + ", " + saved.getSecurity() + ", port " + saved.getPort());
        return toResponse(saved);
    }

    /** The sender, when e-mail is set up and switched on. */
    @Transactional(readOnly = true)
    public Optional<ConfiguredSender> sender() {
        MailSettings settings = stored();
        if (!settings.usable()) return Optional.empty();
        return Optional.of(build(settings));
    }

    /** Sends a short message with the stored settings, also while e-mail is switched off, to check them. */
    @Transactional(readOnly = true)
    public void sendTest(String to) {
        MailSettings settings = stored();
        if (settings.getHost() == null || settings.getFromAddress() == null) {
            throw new MailException("Save the server address and the sender address first.");
        }
        ConfiguredSender configured = build(settings);
        try {
            MimeMessage message = configured.sender().createMimeMessage();
            MimeMessageHelper helper = configured.start(message, false);
            helper.setTo(to);
            helper.setSubject("HomeLabUI: test e-mail");
            helper.setText("This is a test message from HomeLabUI. E-mail is set up correctly.");
            configured.sender().send(message);
        } catch (Exception e) {
            log.debug("Test e-mail failed", e);
            throw new MailException("The e-mail could not be sent: " + rootMessage(e));
        }
    }

    private ConfiguredSender build(MailSettings settings) {
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(settings.getHost());
        sender.setPort(settings.getPort());
        sender.setDefaultEncoding("UTF-8");
        boolean auth = settings.getUsername() != null;
        if (auth) {
            sender.setUsername(settings.getUsername());
            sender.setPassword(settings.getPassword());
        }
        Properties props = sender.getJavaMailProperties();
        props.put("mail.smtp.auth", String.valueOf(auth));
        props.put("mail.smtp.connectiontimeout", String.valueOf(TIMEOUT_MS));
        props.put("mail.smtp.timeout", String.valueOf(TIMEOUT_MS));
        props.put("mail.smtp.writetimeout", String.valueOf(TIMEOUT_MS));
        switch (settings.getSecurity()) {
            case STARTTLS -> {
                props.put("mail.smtp.starttls.enable", "true");
                props.put("mail.smtp.starttls.required", "true");
            }
            case SSL -> {
                sender.setProtocol("smtps");
                props.put("mail.smtps.auth", String.valueOf(auth));
                props.put("mail.smtps.connectiontimeout", String.valueOf(TIMEOUT_MS));
                props.put("mail.smtps.timeout", String.valueOf(TIMEOUT_MS));
                props.put("mail.smtps.writetimeout", String.valueOf(TIMEOUT_MS));
                props.put("mail.smtp.ssl.checkserveridentity", "true");
                props.put("mail.smtps.ssl.checkserveridentity", "true");
            }
            case NONE -> {
            }
        }
        try {
            InternetAddress from = settings.getFromName() == null
                    ? new InternetAddress(settings.getFromAddress(), true)
                    : new InternetAddress(settings.getFromAddress(), settings.getFromName(), "UTF-8");
            return new ConfiguredSender(sender, from);
        } catch (Exception e) {
            throw new MailException("The sender address is not valid.");
        }
    }

    private MailSettings stored() {
        return repository.findById(MailSettings.SINGLE_ID).orElseGet(() -> MailSettings.builder().build());
    }

    private static MailSettingsResponse toResponse(MailSettings settings) {
        return new MailSettingsResponse(settings.isEnabled(), settings.getHost(), settings.getPort(), settings.getSecurity(),
                settings.getUsername(), settings.getPassword() != null && !settings.getPassword().isEmpty(),
                settings.getFromAddress(), settings.getFromName(), settings.getUpdatedAt(), settings.getUpdatedBy());
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    static String rootMessage(Throwable e) {
        Throwable cause = e;
        while (cause.getCause() != null && cause.getCause() != cause) cause = cause.getCause();
        String message = cause.getMessage();
        return message == null ? cause.getClass().getSimpleName() : message;
    }
}
