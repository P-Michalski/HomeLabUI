package com.example.backend.domain.mail;

/** How the connection to the SMTP server is protected. */
public enum MailSecurity {
    /** Plain connection, e.g. a relay on the local network (usually port 25). */
    NONE,
    /** Plain connection upgraded with STARTTLS (usually port 587). */
    STARTTLS,
    /** TLS from the first byte, "SMTPS" (usually port 465). */
    SSL
}
