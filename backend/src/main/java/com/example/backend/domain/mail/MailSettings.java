package com.example.backend.domain.mail;

import com.example.backend.infrastructure.security.encryption.AttributeEncryptor;
import jakarta.persistence.*;
import lombok.*;

import java.time.ZonedDateTime;

/**
 * The outgoing e-mail server, set by an administrator in the app. There is at most one row (id 1). The password is
 * stored encrypted with ENCRYPTION_KEY and is never sent back to the browser.
 */
@Entity
@Table(name = "mail_settings")
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class MailSettings {
    public static final short SINGLE_ID = 1;

    @Id
    @Builder.Default
    private Short id = SINGLE_ID;

    @Builder.Default
    @Column(nullable = false)
    private boolean enabled = false;

    @Column(length = 255)
    private String host;

    @Builder.Default
    @Column(nullable = false)
    private int port = 587;

    @Builder.Default
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private MailSecurity security = MailSecurity.STARTTLS;

    @Column(length = 255)
    private String username;

    @Convert(converter = AttributeEncryptor.class)
    @Column(columnDefinition = "TEXT")
    @ToString.Exclude
    private String password;

    @Column(name = "from_address", length = 255)
    private String fromAddress;

    @Column(name = "from_name", length = 100)
    private String fromName;

    @Column(name = "updated_at")
    private ZonedDateTime updatedAt;

    @Column(name = "updated_by", length = 100)
    private String updatedBy;

    /** Switched on and has what sending needs. */
    public boolean usable() {
        return enabled && host != null && !host.isBlank() && fromAddress != null && !fromAddress.isBlank();
    }
}
