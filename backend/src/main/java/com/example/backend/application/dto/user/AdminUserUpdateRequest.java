package com.example.backend.application.dto.user;

import com.example.backend.domain.user.Role;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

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

    @NotNull
    private Role role;

    @NotNull
    private boolean enabled;

    @NotNull
    private boolean locked;
}
