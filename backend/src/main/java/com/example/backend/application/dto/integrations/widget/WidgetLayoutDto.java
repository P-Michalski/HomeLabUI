package com.example.backend.application.dto.integrations.widget;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record WidgetLayoutDto(
        @NotNull UUID id,
        int x,
        int y,
        int width,
        int height
) {
}
