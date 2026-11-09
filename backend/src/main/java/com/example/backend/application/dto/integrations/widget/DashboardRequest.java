package com.example.backend.application.dto.integrations.widget;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DashboardRequest(@NotBlank @Size(max = 60) String name) {
}
