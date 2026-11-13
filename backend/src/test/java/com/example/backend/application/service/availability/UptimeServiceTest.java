package com.example.backend.application.service.availability;

import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.problems.IntegrationWatcher.IntegrationCheck;
import com.example.backend.domain.availability.AvailabilityHour;
import com.example.backend.domain.availability.AvailabilityHourRepository;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.user.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class UptimeServiceTest {
    private static final Instant NOW = Instant.parse("2026-11-12T10:20:00Z");
    private final User user = User.builder().id(UUID.randomUUID()).build();
    private final Integration kuma = integration("Uptime Kuma");
    private final Integration nas = integration("NAS");
    private final AvailabilityHourRepository repository = mock(AvailabilityHourRepository.class);
    private UptimeService service;

    @BeforeEach
    void setUp() {
        IntegrationSecurityService security = mock(IntegrationSecurityService.class);
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(kuma, nas));
        service = new UptimeService(repository, security, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    private static Integration integration(String name) {
        Integration integration = new Integration();
        integration.setId(UUID.randomUUID());
        integration.setName(name);
        integration.setType(IntegrationType.UPTIME_KUMA);
        return integration;
    }

    private AvailabilityHour hour(Integration integration, String at, int checks, int failures, long millis, String reason) {
        return AvailabilityHour.builder().integrationId(integration.getId()).hour(Instant.parse(at)).checks(checks).failures(failures)
                .totalResponseMs(millis).lastReason(reason).build();
    }

    @Test
    void countsEachCheckInItsHour() {
        service.record(new IntegrationCheck(kuma, Instant.parse("2026-11-12T10:15:30Z"), false, 120, "AUTH", List.of(), List.of()));
        verify(repository).record(kuma.getId(), Instant.parse("2026-11-12T10:00:00Z"), 1, 120, "AUTH");
    }

    @Test
    void splitsTheLastDayIntoHourlyBars() {
        when(repository.findByIntegrationIdInAndHourGreaterThanEqualOrderByHour(any(), eq(Instant.parse("2026-11-11T11:00:00Z"))))
                .thenReturn(List.of(
                        hour(kuma, "2026-11-12T09:00:00Z", 60, 0, 6000, null),
                        hour(kuma, "2026-11-12T10:00:00Z", 20, 5, 4000, "UNREACHABLE")));

        UptimeService.UptimeReport report = service.report(user, "24h");
        assertEquals(24, report.times().size());
        assertEquals(Instant.parse("2026-11-11T11:00:00Z").getEpochSecond(), report.times().get(0));
        assertEquals(3600, report.bucketSeconds());

        UptimeService.IntegrationUptime first = report.integrations().get(0);
        assertEquals("NAS", first.name(), "sorted by name");
        assertNull(first.uptime(), "never checked");
        assertTrue(first.bars().stream().allMatch(bar -> bar.uptime() == null));

        UptimeService.IntegrationUptime kumaUptime = report.integrations().get(1);
        assertEquals(93.75, kumaUptime.uptime());
        assertEquals(125, kumaUptime.responseMs());
        assertEquals(100.0, kumaUptime.bars().get(22).uptime());
        assertEquals(75.0, kumaUptime.bars().get(23).uptime());
        assertEquals("UNREACHABLE", kumaUptime.bars().get(23).reason());
        assertNull(kumaUptime.bars().get(0).uptime());
    }

    @Test
    void groupsHoursIntoDaysForLongRanges() {
        when(repository.findByIntegrationIdInAndHourGreaterThanEqualOrderByHour(any(), any())).thenReturn(List.of(
                hour(kuma, "2026-11-12T09:00:00Z", 60, 0, 600, null),
                hour(kuma, "2026-11-12T10:00:00Z", 60, 60, 600, "AUTH")));
        UptimeService.UptimeReport report = service.report(user, "30d");
        assertEquals(30, report.times().size());
        assertEquals(86400, report.bucketSeconds());
        UptimeService.Bar last = report.integrations().get(1).bars().get(29);
        assertEquals(50.0, last.uptime());
        assertEquals(120, last.checks());
    }

    @Test
    void neverRoundsAFailureUpToAHundred() {
        assertEquals(99.998, UptimeService.percent(60_000, 1));
        assertEquals(100.0, UptimeService.percent(10, 0));
        assertEquals(0.0, UptimeService.percent(10, 10));
    }

    @Test
    void unknownRangesFallBackToTheLastDay() {
        assertEquals("24h", service.report(user, "forever").range());
    }
}
