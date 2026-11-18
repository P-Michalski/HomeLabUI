package com.example.backend.application.service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;
import org.thymeleaf.TemplateEngine;
import org.thymeleaf.context.Context;

import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;

@Service
@RequiredArgsConstructor
@Slf4j
public class EmailService {
    @Value("${security.password-reset-token.expiration-minutes}")
    private int expirationMinutes;

    private final JavaMailSender mailSender;
    private final TemplateEngine templateEngine;

    @Value("${app.mail.from:noreply@homelabui.local}")
    private String mailFrom;

    @Async
    public void sendPasswordResetEmail(String mailTo, String resetLink) {
        try {
            Context context = new Context();
            context.setVariable("resetLink", resetLink);
            context.setVariable("expirationMinutes", expirationMinutes);

            String htmlContent = templateEngine.process("email/password-reset", context);

            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, "UTF-8");

            helper.setTo(mailTo);
            helper.setFrom(mailFrom);
            helper.setSubject("Reset your password");
            helper.setText(htmlContent, true);

            mailSender.send(message);
        } catch (MessagingException e) {
            log.error("Error sending password reset email to {}: {}", mailTo, e.getMessage());
        }
    }

    private static final DateTimeFormatter WHEN = DateTimeFormatter.ofPattern("dd.MM.yyyy HH:mm");

    /** An invitation to make an account, sent when the administrator gives an e-mail address. */
    @Async
    public void sendInvitationEmail(String mailTo, String link, ZonedDateTime expiresAt) {
        sendLink(mailTo, "Zaproszenie do HomeLabUI", "Zaproszenie do HomeLabUI",
                "Administrator zaprosił Cię do HomeLabUI. Kliknij przycisk, aby założyć konto hasłem albo przez GitHub lub Google.",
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
        try {
            Context context = new Context();
            context.setVariable("title", title);
            context.setVariable("message", message);
            context.setVariable("button", button);
            context.setVariable("link", link);
            context.setVariable("expiresAt", WHEN.format(expiresAt.withZoneSameInstant(java.time.ZoneId.systemDefault())));

            MimeMessage mail = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(mail, true, "UTF-8");
            helper.setTo(mailTo);
            helper.setFrom(mailFrom);
            helper.setSubject(subject);
            helper.setText(templateEngine.process("email/action-link", context), true);
            mailSender.send(mail);
        } catch (MessagingException | RuntimeException e) {
            log.error("Error sending '{}' to {}: {}", subject, mailTo, e.getMessage());
        }
    }
}
