package com.example.backend.application.dto.user;

import com.example.backend.domain.user.AuthProvider;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.ZonedDateTime;
import java.util.UUID;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class UserResponse {
    private UUID id;

    private String username;
    private String email;
    private String firstName;
    private String lastName;
    private String avatarUrl;

    private String locale;
    private String description;
    /** The saved appearance as JSON, or null when the user never picked one. */
    private String themeConfig;

    private Role role;
    private AuthProvider provider;

    private boolean enabled;
    private boolean locked;

    private ZonedDateTime lastLogin;
    private ZonedDateTime createdAt;
    /** Whether the first-login tour was finished or skipped. */
    private boolean onboardingCompleted;

    /** Two-step login with an authenticator app. */
    private boolean mfaEnabled;
    private int passkeys;
    /** The administrator requires two-step login of this account. */
    private boolean twoStepRequired;
    /** Required but not set up yet: until it is, the account can only open its security settings. */
    private boolean twoStepSetupRequired;
    /** The account still has the first-start credentials and must replace them before anything else. */
    private boolean credentialsChangeRequired;

    public static UserResponse fromEntity(User user) {
        return UserResponse.builder()
                .id(user.getId())
                .username(user.getUsername())
                .email(user.getEmail())
                .firstName(user.getFirstName())
                .lastName(user.getLastName())
                .avatarUrl(user.getAvatarUrl())
                .locale(user.getLocale())
                .description(user.getDescription())
                .themeConfig(user.getThemeConfig())
                .role(user.getRole())
                .provider(user.getProvider())
                .enabled(user.isEnabled())
                .locked(user.isLocked())
                .lastLogin(user.getLastLogin())
                .createdAt(user.getCreatedAt())
                .onboardingCompleted(user.getOnboardingCompletedAt() != null)
                .mfaEnabled(user.isMfaEnabled())
                .passkeys(user.getPasskeyCount())
                .twoStepRequired(user.isTwoStepRequired())
                .twoStepSetupRequired(user.needsTwoStepSetup())
                .credentialsChangeRequired(user.isCredentialsChangeRequired())
                .build();
    }
}
