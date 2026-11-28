package com.example.backend.domain.user;

import com.example.backend.infrastructure.security.encryption.AttributeEncryptor;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.time.ZonedDateTime;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "users")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class User implements UserDetails {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 50)
    private String username;

    @Column(nullable = false, unique = true, length = 100)
    private String email;

    @ToString.Exclude
    private String password;

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    @Builder.Default
    private Role role = Role.USER;

    @Enumerated(EnumType.STRING)
    @Column(length = 20, nullable = false)
    @Builder.Default
    private AuthProvider provider = AuthProvider.LOCAL;

    @Column(nullable = false)
    @Builder.Default
    private boolean enabled = true;

    @Column(nullable = false)
    @Builder.Default
    private boolean locked = false;

    @Column(name = "mfa_enabled", nullable = false)
    @Builder.Default
    private boolean mfaEnabled = false;

    @Column(name = "mfa_secret")
    @Convert(converter = AttributeEncryptor.class)
    @ToString.Exclude
    private String mfaSecret;

    /** The TOTP time step of the last accepted code. A code is valid once: later logins need a later step. */
    @Column(name = "mfa_last_step")
    private Long mfaLastStep;

    /** Set by an administrator: the account must have an authenticator app or a passkey before it can do anything else. */
    @Column(name = "two_step_required", nullable = false)
    @Builder.Default
    private boolean twoStepRequired = false;

    /**
     * The account still has the well-known first-start credentials (the built-in administrator): until it sets its
     * own login, e-mail and password, it can do nothing else.
     */
    @Column(name = "credentials_change_required", nullable = false)
    @Builder.Default
    private boolean credentialsChangeRequired = false;

    /** How many passkeys the account has; read with the user, never written. */
    @org.hibernate.annotations.Formula("(select count(*) from passkeys p where p.user_id = id)")
    @Setter(AccessLevel.NONE)
    @Builder.Default
    private int passkeyCount = 0;

    @Column(name = "avatar_url")
    private String avatarUrl;

    @Column(name = "first_name", length = 50)
    private String firstName;

    @Column(name = "last_name", length = 50)
    private String lastName;

    @Column(length = 5)
    private String locale;

    @Column(columnDefinition = "TEXT")
    private String description;

    /** The appearance the user picked, as JSON written by the frontend. */
    @Column(name = "theme_config", columnDefinition = "TEXT")
    private String themeConfig;

    @CreationTimestamp
    @Column(name = "created_at")
    private ZonedDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private ZonedDateTime updatedAt;

    @Column(name = "last_login")
    private ZonedDateTime lastLogin;

    /** When the first-login tour was finished or skipped; null shows it after the next sign-in. */
    @Column(name = "onboarding_completed_at")
    private ZonedDateTime onboardingCompletedAt;

    /** Signs in with a second step: an authenticator app or a passkey. */
    public boolean hasTwoStepLogin() {
        return mfaEnabled || passkeyCount > 0;
    }

    /** The administrator requires two-step login and the account has none yet. */
    public boolean needsTwoStepSetup() {
        return twoStepRequired && !hasTwoStepLogin();
    }

    // UserDetails for Spring Security

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return List.of(new SimpleGrantedAuthority("ROLE_" + role.name()));
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return !locked;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return enabled;
    }
}
