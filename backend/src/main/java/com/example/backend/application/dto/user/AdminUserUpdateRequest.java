package com.example.backend.application.dto.user;

import com.example.backend.domain.user.Role;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * A partial update: a field left out (null) keeps its current value, and an empty string clears a text
 * field. Before, a missing field was written as null or false, so sending only a new role also disabled
 * the account.
 */
@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class AdminUserUpdateRequest {
    @Size(max = 50, message = "First name cannot exceed 50 characters")
    private String firstName;

    @Size(max = 50, message = "Last name cannot exceed 50 characters")
    private String lastName;

    @Size(max = 255, message = "Avatar URL is too long")
    private String avatarUrl;

    @Size(max = 2000, message = "Description cannot exceed 2000 characters")
    private String description;

    @Size(max = 5, message = "Locale must be up to 5 characters (e.g. pl, en-US)")
    private String locale;

    private Role role;

    private Boolean enabled;

    private Boolean locked;

    /** Require two-step login (an authenticator app or a passkey) of the account. */
    private Boolean twoStepRequired;
}
