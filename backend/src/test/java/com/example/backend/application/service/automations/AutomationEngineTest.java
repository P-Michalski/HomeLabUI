package com.example.backend.application.service.automations;

import com.example.backend.application.dto.problems.ProblemDtos.ProblemResponse;
import com.example.backend.application.service.ProblemLogService;
import com.example.backend.domain.automations.Automation;
import com.example.backend.domain.automations.AutomationRepository;
import com.example.backend.domain.automations.AutomationTrigger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyMap;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AutomationEngineTest {
    private static final UUID OWNER = UUID.randomUUID();
    private static final UUID KUMA = UUID.randomUUID();
    private static final Instant NOW = Instant.parse("2026-11-16T07:30:20Z");

    private final AutomationRepository automations = mock(AutomationRepository.class);
    private final AutomationService service = mock(AutomationService.class);
    private final ProblemLogService problemLog = mock(ProblemLogService.class);
    private final List<ProblemResponse> open = new ArrayList<>();
    private final List<ProblemResponse> history = new ArrayList<>();
    private Instant now = NOW;
    private AutomationEngine engine;

    private static ProblemResponse problem(long id, String severity, String title, Instant firstSeen, Instant resolvedAt) {
        return new ProblemResponse(id, KUMA, "Uptime Kuma", "monitors", severity, title, null, firstSeen, firstSeen, null, resolvedAt);
    }

    private static ProblemResponse problem(long id, String severity, String title) {
        return problem(id, severity, title, NOW.minusSeconds(3600), null);
    }

    private static Automation rule(AutomationTrigger trigger, Map<String, Object> config) {
        return Automation.builder().id(UUID.randomUUID()).ownerId(OWNER).name("rule").triggerType(trigger).triggerConfig(config)
                .actions(List.of(Map.of("type", "NOTIFY", "message", "{problem}"))).cooldownMinutes(10).build();
    }

    @BeforeEach
    void setUp() {
        when(problemLog.open(OWNER)).thenAnswer(call -> new ArrayList<>(open));
        when(problemLog.history(OWNER)).thenAnswer(call -> new ArrayList<>(history));
        engine = new AutomationEngine(automations, service, problemLog, new Clock() {
            @Override
            public ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return now;
            }
        }, ZoneOffset.UTC);
    }

    @Test
    void theFirstCheckAfterAStartOnlyNotesTheTime() {
        Automation opened = rule(AutomationTrigger.PROBLEM_OPENED, Map.of("minSeverity", "warning"));
        when(automations.findByEnabledTrueAndTriggerType(AutomationTrigger.PROBLEM_OPENED)).thenReturn(List.of(opened));
        open.add(problem(1, "bad", "Jellyfin is down", NOW.minusSeconds(10), null));

        engine.afterCheck();

        verify(service, after(300).never()).run(any(), any(), anyMap());
    }

    @Test
    void problemsThatAppearedOrStoppedSinceTheLastCheckRunTheirAutomations() {
        Automation opened = rule(AutomationTrigger.PROBLEM_OPENED, Map.of("minSeverity", "warning"));
        Automation resolved = rule(AutomationTrigger.PROBLEM_RESOLVED, Map.of("minSeverity", "warning"));
        when(automations.findByEnabledTrueAndTriggerType(AutomationTrigger.PROBLEM_OPENED)).thenReturn(List.of(opened));
        when(automations.findByEnabledTrueAndTriggerType(AutomationTrigger.PROBLEM_RESOLVED)).thenReturn(List.of(resolved));
        open.add(problem(1, "bad", "Old problem"));
        engine.afterCheck();

        now = NOW.plusSeconds(60);
        open.add(problem(2, "warning", "Certificate expires", NOW.plusSeconds(55), null));
        history.add(problem(3, "bad", "Jellyfin is down", NOW.minusSeconds(600), NOW.plusSeconds(55)));
        history.add(problem(4, "bad", "Long gone", NOW.minusSeconds(900), NOW.minusSeconds(300)));
        engine.afterCheck();

        verify(service, timeout(2000)).run(eq(opened), contains("Certificate expires"), anyMap());
        verify(service, timeout(2000)).run(eq(resolved), contains("Jellyfin is down"), anyMap());
        verify(service, after(300).never()).run(eq(opened), contains("Old problem"), anyMap());
        verify(service, after(100).never()).run(eq(resolved), contains("Long gone"), anyMap());
    }

    @Test
    void theCooldownKeepsOneRunForProblemsThatArriveTogether() {
        Automation opened = rule(AutomationTrigger.PROBLEM_OPENED, Map.of("minSeverity", "warning"));
        when(automations.findByEnabledTrueAndTriggerType(AutomationTrigger.PROBLEM_OPENED)).thenReturn(List.of(opened));
        engine.afterCheck();

        now = NOW.plusSeconds(60);
        open.add(problem(1, "bad", "one", NOW.plusSeconds(50), null));
        open.add(problem(2, "bad", "two", NOW.plusSeconds(50), null));
        engine.afterCheck();

        verify(service, after(500).times(1)).run(eq(opened), any(), anyMap());
    }

    @Test
    void problemsAreMatchedByIntegrationSeverityAndText() {
        ProblemResponse warning = problem(1, "warning", "Disk almost full");

        assertTrue(AutomationEngine.matches(Map.of("minSeverity", "warning"), warning));
        assertFalse(AutomationEngine.matches(Map.of("minSeverity", "bad"), warning));
        assertTrue(AutomationEngine.matches(Map.of("minSeverity", "warning", "integrationId", KUMA.toString()), warning));
        assertFalse(AutomationEngine.matches(Map.of("minSeverity", "warning", "integrationId", UUID.randomUUID().toString()), warning));
        assertTrue(AutomationEngine.matches(Map.of("minSeverity", "warning", "text", "DISK"), warning));
        assertTrue(AutomationEngine.matches(Map.of("minSeverity", "warning", "text", "kuma"), warning));
        assertFalse(AutomationEngine.matches(Map.of("minSeverity", "warning", "text", "memory"), warning));
    }

    @Test
    void schedulesRunOnceInTheirMinuteOnTheirDays() {
        ZonedDateTime monday = ZonedDateTime.of(2026, 11, 16, 7, 30, 5, 0, ZoneId.of("UTC"));
        Map<String, Object> weekdays = Map.of("time", "07:30", "days", List.of(1, 2, 3, 4, 5));

        assertTrue(AutomationEngine.due(weekdays, null, monday));
        assertFalse(AutomationEngine.due(weekdays, monday.toInstant().minusSeconds(3), monday));
        // A run by hand a moment before the minute does not cancel the schedule.
        assertTrue(AutomationEngine.due(weekdays, monday.toInstant().minusSeconds(30), monday));
        assertTrue(AutomationEngine.due(weekdays, monday.toInstant().minusSeconds(86_400), monday));
        assertFalse(AutomationEngine.due(weekdays, null, monday.plusMinutes(1)));
        assertFalse(AutomationEngine.due(weekdays, null, monday.plusDays(5)));
        assertFalse(AutomationEngine.due(Map.of("time", "nonsense", "days", List.of(1)), null, monday));
    }
}
