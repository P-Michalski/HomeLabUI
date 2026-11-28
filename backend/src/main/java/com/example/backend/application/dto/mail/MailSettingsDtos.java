package com.example.backend.application.dto.mail;

import com.example.backend.domain.mail.MailSecurity;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.ZonedDateTime;

public final class MailSettingsDtos {
    private MailSettingsDtos() {
    }

    /** What the administrator sees; the password only as "set" or "not set". */
    public record MailSettingsResponse(boolean enabled, String host, int port, MailSecurity security, String username,
                                       boolean passwordSet, String fromAddress, String fromName,
                                       ZonedDateTime updatedAt, String updatedBy) {
    }

    /**
     * A change of the settings. A null password keeps the stored one; an empty one removes it (servers that accept
     * mail without logging in).
     */
    public record MailSettingsRequest(
            boolean enabled,
            @Size(max = 255) String host,
            @Min(1) @Max(65535) int port,
            @NotNull MailSecurity security,
            @Size(max = 255) String username,
            @Size(max = 500) String password,
            @Email @Size(max = 255) String fromAddress,
            @Size(max = 100) String fromName) {
    }

    /** Where the test message goes. */
    public record MailTestRequest(@NotBlank @Email @Size(max = 255) String to) {
    }
}
