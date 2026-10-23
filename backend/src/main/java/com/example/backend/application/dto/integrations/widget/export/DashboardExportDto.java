package com.example.backend.application.dto.integrations.widget.export;

import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.WidgetType;

import java.util.List;
import java.util.Map;

public record DashboardExportDto(
        String layoutName,
        List<WidgetExportDto> widgets
) {
}
