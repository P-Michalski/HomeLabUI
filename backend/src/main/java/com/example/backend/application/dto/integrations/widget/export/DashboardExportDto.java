package com.example.backend.application.dto.integrations.widget.export;

import java.util.List;

/**
 * A dashboard as a file: its name and widgets, each with the type of integration it needs instead of a
 * specific integration, so it can be imported on another HomeLabUI. Files from before the format field
 * existed have no format and version and are still accepted.
 */
public record DashboardExportDto(
        String format,
        Integer version,
        String layoutName,
        List<WidgetExportDto> widgets
) {
    public static final String FORMAT = "homelab-ui-dashboard";
    public static final int VERSION = 1;
}
