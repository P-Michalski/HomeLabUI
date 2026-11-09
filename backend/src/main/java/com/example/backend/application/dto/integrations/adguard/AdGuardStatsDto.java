package com.example.backend.application.dto.integrations.adguard;

public record AdGuardStatsDto(
        long numDnsQueries,
        long numBlockedFiltering,
        long numReplacedSafebrowsing,
        long numReplacedSafesearch,
        long numReplacedParental,
        double avgProcessingTimeMs
) {
}
