package com.example.backend.application.dto.integrations.adguard;

import java.util.List;

public record AdGuardResponseTimeDto(
        double averageMs,
        List<UpstreamResponseTime> upstreams
) {
    public record UpstreamResponseTime(String upstream, double averageMs) {
    }
}
