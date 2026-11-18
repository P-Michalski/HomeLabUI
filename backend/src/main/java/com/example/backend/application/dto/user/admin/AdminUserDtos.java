package com.example.backend.application.dto.user.admin;

import com.example.backend.application.dto.user.UserResponse;
import com.example.backend.domain.user.Invitation;
import com.example.backend.domain.user.Role;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.UUID;

/** What the administrator's user management sends and gets back. */
public final class AdminUserDtos {
    private AdminUserDtos() {
    }

    /** An account made by an administrator; the person sets their own password with the link that comes back. */
    public record CreateUserRequest(
            @NotBlank @Email @Size(max = 100) String email,
            @NotBlank @Size(min = 3, max = 50) @Pattern(regexp = "^[A-Za-z0-9._-]+$",
                    message = "Username may contain letters, digits, dots, dashes and underscores") String username,
            @NotNull Role role,
            @Size(max = 50) String firstName,
            @Size(max = 50) String lastName) {
    }

    /** The new account, and the link that sets its password (also e-mailed). */
    public record CreatedUser(UserResponse user, String setupLink, ZonedDateTime setupLinkExpiresAt) {
    }

    /** An empty e-mail makes a link anyone who gets it can use; with an e-mail, only that address can. */
    public record CreateInvitationRequest(
            @Email @Size(max = 100) String email,
            @NotNull Role role,
            @Min(1) @Max(30) int validDays) {
    }

    /** The link is shown once, when the invitation is made; only its hash is kept. */
    public record CreatedInvitation(InvitationResponse invitation, String link) {
    }

    public record InvitationResponse(UUID id, String email, Role role, Invitation.Status status, String createdBy,
                                     ZonedDateTime createdAt, ZonedDateTime expiresAt, ZonedDateTime usedAt,
                                     String usedBy) {
    }

    /** What the sign-up page shows about an invitation before anyone uses it. */
    public record InvitationInfo(String email, Role role, ZonedDateTime expiresAt) {
    }

    /** One integration and what a user may do with it. Administrators may always do everything. */
    public record IntegrationAccess(UUID integrationId, String name, String type, boolean canRead, boolean canExecute) {
    }

    public record AccessUpdate(@NotNull UUID integrationId, boolean canRead, boolean canExecute) {
    }

    public record AccessUpdateRequest(@NotNull @Valid List<AccessUpdate> access) {
    }
}
