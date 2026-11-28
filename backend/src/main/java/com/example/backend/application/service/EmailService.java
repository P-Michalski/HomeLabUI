package com.example.backend.application.service;

import com.example.backend.application.service.mail.MailSettingsService;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;

import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;

/**
 * Account e-mails: password-reset links, account set-up links and invitations. They go through the mail server an
 * administrator set up in the app; without one nothing is sent and the administrator copies the links from the UI.
 */
@Service
@RequiredArgsConstructor
@Slf4j
public class EmailService {
    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm");

    @Value("${security.password-reset-token.expiration-minutes}")
    private int expirationMinutes;

    private final MailSettingsService mail;
    private final TemplateEngine templateEngine;

    /** Whether e-mail is set up, so that links can be sent at all. */
    public boolean available() {
        return mail.available();
    }

    @Async
    public void sendPasswordResetEmail(String mailTo, String resetLink) {
        Context context = new Context();
        context.setVariable("resetLink", resetLink);
        context.setVariable("expirationMinutes", expirationMinutes);
        send(mailTo, "Reset your password", "email/password-reset", context);
    }

    /** An invitation to make an account, sent when the administrator gives an e-mail address. */
    @Async
    public void sendInvitationEmail(String mailTo, String link, ZonedDateTime expiresAt) {
        sendLink(mailTo, "Zaproszenie do HomeLabUI", "Zaproszenie do HomeLabUI",
                "Administrator zaprosił Cię do HomeLabUI. Kliknij przycisk, aby założyć konto.",
                "Załóż konto", expiresAt, link);
    }

    /** The link that sets the password of an account an administrator made. */
    @Async
    public void sendAccountSetupEmail(String mailTo, String link, ZonedDateTime expiresAt) {
        sendLink(mailTo, "Twoje konto w HomeLabUI", "Twoje konto jest gotowe",
                "Administrator założył dla Ciebie konto w HomeLabUI. Kliknij przycisk, aby ustawić hasło i się zalogować.",
                "Ustaw hasło", expiresAt, link);
    }

    private void sendLink(String mailTo, String subject, String title, String message, String button, ZonedDateTime expiresAt, String link) {
        Context context = new Context();
        context.setVariable("title", title);
        context.setVariable("message", message);
        context.setVariable("button", button);
        context.setVariable("link", link);
        context.setVariable("expiresAt", WHEN.format(expiresAt.withZoneSameInstant(ZoneId.systemDefault())));
        send(mailTo, subject, "email/action-link", context);
    }

    private void send(String mailTo, String subject, String template, Context context) {
        var configured = mail.sender();
        if (configured.isEmpty()) {
            log.info("E-mail is not set up; '{}' was not sent to {}. The link can be copied in the app.", subject, mailTo);
            return;
        }
        try {
            MimeMessage message = configured.get().sender().createMimeMessage();
            MimeMessageHelper helper = configured.get().start(message, true);
            helper.setTo(mailTo);
            helper.setSubject(subject);
            helper.setText(templateEngine.process(template, context), true);
            configured.get().sender().send(message);
        } catch (Exception e) {
            log.error("Error sending '{}' to {}: {}", subject, mailTo, e.getMessage());
        }
    }
}
