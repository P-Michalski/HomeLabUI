package com.example.backend.application.dto.user.mfa;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class MfaEnableRequest {
    @NotBlank(message = "Code is required")
    private String code;
}
