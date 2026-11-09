package com.example.backend.application.dto.integrations.uptimekuma;

import java.util.Map;

public record UptimeKumaMonitorDto(
        String id,
        String name,
        String type,
        String status,
        Double responseTimeMs,
        // Both maps are keyed by Uptime Kuma's window label, such as 1d, 30d or 365d.
        Map<String, Double> uptimeRatio,
        Map<String, Double> averageResponseMs,
        Integer certDaysRemaining,
        Boolean certValid
) {
}
