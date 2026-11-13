package com.example.backend.application.dto.integrations.widget.export;

import com.example.backend.domain.integrations.integration.IntegrationType;

import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * A dashboard file to import, optionally with the integration to use for a type when the user has several.
 * The fields of an exported file can be sent as they are.
 */
public record DashboardImportRequest(
        String format,
        Integer version,
        String layoutName,
        List<WidgetExportDto> widgets,
        Map<IntegrationType, UUID> integrations
) {
    public DashboardExportDto board() {
        return new DashboardExportDto(format, version, layoutName, widgets);
    }
}
