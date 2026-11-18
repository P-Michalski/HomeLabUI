package com.example.backend.application.service;

import com.example.backend.application.dto.user.UserResponse;
import com.example.backend.application.dto.user.admin.AdminUserDtos.AccessUpdate;
import com.example.backend.application.dto.user.admin.AdminUserDtos.CreateUserRequest;
import com.example.backend.application.dto.user.admin.AdminUserDtos.CreatedUser;
import com.example.backend.application.dto.user.admin.AdminUserDtos.IntegrationAccess;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.permissions.IntegrationPermission;
import com.example.backend.domain.integrations.permissions.IntegrationPermissionRepository;
import com.example.backend.domain.tokens.PasswordResetToken;
import com.example.backend.domain.tokens.PasswordResetTokenRepository;
import com.example.backend.domain.user.AuthProvider;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.ZonedDateTime;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * What only an administrator does with accounts: makes one (the person sets the password from a link), deletes
 * one, and decides which integrations an ordinary user may see and use. Accounts cannot be made any other way
 * except by an invitation.
 */
@Service
@RequiredArgsConstructor
public class UserAdminService {
    /** An account the administrator made has three days to get a password. */
    static final long SETUP_LINK_HOURS = 72;

    private final UserRepository users;
    private final PasswordResetTokenRepository resetTokens;
    private final IntegrationRepository integrations;
    private final IntegrationPermissionRepository permissions;
    private final EmailService emailService;
    private final AuditService audit;

    @Value("${app.frontend-url:http://localhost:4200}")
    private String frontendUrl = "http://localhost:4200";

    @Transactional
    public CreatedUser create(CreateUserRequest request) {
        String email = request.email().trim().toLowerCase();
        String username = request.username().trim();
        if (users.existsByEmail(email)) throw new IllegalStateException("Email is already in use");
        if (users.existsByUsername(username)) throw new IllegalStateException("Username is already in use");
        User user = users.save(User.builder()
                .email(email)
                .username(username)
                .firstName(blankToNull(request.firstName()))
                .lastName(blankToNull(request.lastName()))
                .role(request.role())
                .provider(AuthProvider.LOCAL)
                .enabled(true)
                .locked(false)
                .build());

        String token = UUID.randomUUID().toString();
        ZonedDateTime expires = ZonedDateTime.now().plusHours(SETUP_LINK_HOURS);
        resetTokens.save(PasswordResetToken.builder().token(token).user(user).expiryDate(expires).build());
        String link = frontendUrl + "/reset-password?token=" + token + "&setup=1";
        emailService.sendAccountSetupEmail(email, link, expires);
        audit.record(AuditAction.USER_CREATED, true, username, "role " + request.role());
        return new CreatedUser(UserResponse.fromEntity(user), link, expires);
    }

    /**
     * Deletes an account with everything that is only its own (boards, automations, sessions, notification
     * channels). Integrations belong to the homelab, not to a person, so they stay. Nobody deletes their own account
     * here, which also keeps at least one administrator.
     */
    @Transactional
    public void delete(UUID id, String adminUsername) {
        User user = users.findById(id).orElseThrow(() -> new IllegalStateException("User not found"));
        if (user.getUsername().equals(adminUsername)) {
            throw new IllegalStateException("You cannot delete your own account");
        }
        users.delete(user);
        audit.record(AuditAction.USER_DELETED, true, user.getUsername(), user.getEmail());
    }

    /** Every integration with what this user may do with it; an administrator may do everything. */
    @Transactional(readOnly = true)
    public List<IntegrationAccess> access(UUID userId) {
        User user = users.findById(userId).orElseThrow(() -> new IllegalStateException("User not found"));
        boolean admin = user.getRole() == Role.ADMIN;
        Map<UUID, IntegrationPermission> granted = permissions.findAllByUserId(userId).stream()
                .collect(Collectors.toMap(permission -> permission.getIntegration().getId(), Function.identity()));
        return integrations.findAll().stream()
                .sorted(Comparator.comparing(Integration::getName, String.CASE_INSENSITIVE_ORDER))
                .map(integration -> {
                    IntegrationPermission permission = granted.get(integration.getId());
                    return new IntegrationAccess(integration.getId(), integration.getName(), integration.getType().name(),
                            admin || (permission != null && permission.isCanRead()),
                            admin || (permission != null && permission.isCanExecute()));
                })
                .toList();
    }

    /**
     * Saves what an ordinary user may do with each integration listed. Using an integration (actions, updates)
     * needs seeing it, so execute without read is saved as both. Integrations not listed keep their access.
     */
    @Transactional
    public List<IntegrationAccess> updateAccess(UUID userId, List<AccessUpdate> changes) {
        User user = users.findById(userId).orElseThrow(() -> new IllegalStateException("User not found"));
        if (user.getRole() == Role.ADMIN) {
            throw new IllegalStateException("Administrators can always see and use every integration.");
        }
        Map<UUID, IntegrationPermission> granted = new HashMap<>();
        for (IntegrationPermission permission : permissions.findAllByUserId(userId)) {
            granted.put(permission.getIntegration().getId(), permission);
        }
        List<String> summary = new java.util.ArrayList<>();
        for (AccessUpdate change : changes) {
            Integration integration = integrations.findById(change.integrationId())
                    .orElseThrow(() -> new IllegalStateException("Integration not found"));
            boolean execute = change.canExecute();
            boolean read = change.canRead() || execute;
            IntegrationPermission permission = granted.get(integration.getId());
            if (!read) {
                if (permission != null) {
                    permissions.delete(permission);
                    summary.add(integration.getName() + ": none");
                }
                continue;
            }
            if (permission == null) {
                permission = IntegrationPermission.builder().user(user).integration(integration).build();
            } else if (permission.isCanRead() == read && permission.isCanExecute() == execute) {
                continue;
            }
            permission.setCanRead(true);
            permission.setCanExecute(execute);
            permissions.save(permission);
            summary.add(integration.getName() + ": " + (execute ? "read, execute" : "read"));
        }
        if (!summary.isEmpty()) {
            audit.record(AuditAction.PERMISSIONS_CHANGED, true, user.getUsername(), String.join("; ", summary));
        }
        return access(userId);
    }

    private static String blankToNull(String text) {
        return text == null || text.isBlank() ? null : text.trim();
    }
}
