package com.example.backend.domain.user;

import jakarta.persistence.*;
import lombok.*;

import java.time.ZonedDateTime;
import java.util.UUID;

/**
 * A passkey: a WebAuthn credential that signs the user in without a password. The server keeps the public key
 * (inside the attested credential data) and the signature counter, which helps notice a cloned authenticator.
 */
@Entity
@Table(name = "passkeys")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Passkey {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    private User user;

    /** The credential ID, Base64URL without padding, as the browser reports it. */
    @Column(name = "credential_id", nullable = false, unique = true, length = 1400)
    private String credentialId;

    @Column(name = "attested_credential_data", nullable = false)
    private byte[] attestedCredentialData;

    @Column(name = "sign_count", nullable = false)
    private long signCount;

    /** How the browser can reach the authenticator ("internal", "hybrid", "usb"...), comma-separated. */
    @Column(length = 200)
    private String transports;

    @Column(name = "uv_initialized", nullable = false)
    private boolean uvInitialized;

    @Column(name = "backup_eligible")
    private Boolean backupEligible;

    @Column(name = "backup_state")
    private Boolean backupState;

    /** Added as a hardware security key (a YubiKey or similar on USB or NFC). */
    @Column(name = "security_key", nullable = false)
    private boolean securityKey;

    @Column(nullable = false, length = 60)
    private String name;

    @Column(name = "created_at", nullable = false)
    private ZonedDateTime createdAt;

    @Column(name = "last_used_at")
    private ZonedDateTime lastUsedAt;
}
