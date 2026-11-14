package com.example.backend.application.service.automations;

import com.example.backend.application.dto.automations.AutomationDtos.RunResponse;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.automations.Automation;
import com.example.backend.domain.automations.AutomationRepository;
import com.example.backend.domain.automations.AutomationRunRepository;
import com.example.backend.domain.automations.AutomationTrigger;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AutomationServiceTest {
    private static final Instant NOW = Instant.parse("2026-11-14T12:00:00Z");

    private final AutomationRepository automations = mock(AutomationRepository.class);
    private final AutomationRunRepository runs = mock(AutomationRunRepository.class);
    private final AutomationActions actions = mock(AutomationActions.class);
    private final AuditService audit = mock(AuditService.class);
    private final User owner = User.builder().id(UUID.randomUUID()).username("ada").build();
    private AutomationService service;

    @BeforeEach
    void setUp() {
        UserRepository users = mock(UserRepository.class);
        when(users.findById(owner.getId())).thenReturn(Optional.of(owner));
        when(runs.save(any())).thenAnswer(call -> call.getArgument(0));
        service = new AutomationService(automations, runs, actions, mock(IntegrationSecurityService.class), users, audit, Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void schedulesNeedATimeAndDays() {
        Map<String, Object> clean = service.validTrigger(owner, AutomationTrigger.SCHEDULE, Map.of("time", "07:05", "days", List.of(5, 1, 1)));

        assertEquals("07:05", clean.get("time"));
        assertEquals(List.of(1, 5), clean.get("days"));
        assertThrows(IllegalStateException.class, () -> service.validTrigger(owner, AutomationTrigger.SCHEDULE, Map.of("time", "25:00", "days", List.of(1))));
        assertThrows(IllegalStateException.class, () -> service.validTrigger(owner, AutomationTrigger.SCHEDULE, Map.of("time", "07:00", "days", List.of())));
        assertThrows(IllegalStateException.class, () -> service.validTrigger(owner, AutomationTrigger.SCHEDULE, Map.of("time", "07:00", "days", List.of(8))));
    }

    @Test
    void problemTriggersKeepOnlyKnownFields() {
        Map<String, Object> clean = service.validTrigger(owner, AutomationTrigger.PROBLEM_OPENED, Map.of("minSeverity", "bad", "text", " disk ", "extra", "x"));

        assertEquals(Map.of("minSeverity", "bad", "text", "disk"), clean);
        assertThrows(IllegalStateException.class, () -> service.validTrigger(owner, AutomationTrigger.PROBLEM_OPENED, Map.of("minSeverity", "info")));
    }

    @Test
    void aFailedActionDoesNotStopTheNextOneButFailsTheRun() {
        Map<String, Object> restart = Map.of("type", "PORTAINER_CONTAINER", "command", "restart");
        Map<String, Object> notify = Map.of("type", "NOTIFY", "message", "{problem} on {integration}");
        when(actions.run(eq(owner), eq(restart), any())).thenThrow(new IllegalStateException("Cannot reach Portainer."));
        when(actions.run(eq(owner), eq(notify), any())).thenReturn("notified 1 of 1 channels");
        Automation automation = Automation.builder().id(UUID.randomUUID()).ownerId(owner.getId()).name("Jellyfin")
                .triggerType(AutomationTrigger.PROBLEM_OPENED).triggerConfig(Map.of()).actions(List.of(restart, notify)).build();

        RunResponse run = service.run(automation, "problem appeared", Map.of("problem", "Jellyfin is down"));

        assertFalse(run.success());
        assertTrue(run.details().contains("FAILED PORTAINER_CONTAINER: Cannot reach Portainer."));
        assertTrue(run.details().contains("OK notified 1 of 1 channels"));
        assertEquals(NOW, automation.getLastRunAt());
        verify(automations).markRun(automation.getId(), NOW);
        verify(runs).trim(automation.getId(), AutomationService.RUNS_KEPT);
        verify(audit).recordFor(eq(owner.getId()), eq("ada"), eq(AuditAction.AUTOMATION_RUN), eq(false), eq("Jellyfin"), anyString());
    }

    @Test
    void notificationTextIsFilledFromTheProblem() {
        AutomationActions.Context context = new AutomationActions.Context("x", Map.of("problem", "Disk full", "integration", "TrueNAS"));

        assertEquals("Disk full on TrueNAS {unknown}", context.fill("{problem} on {integration} {unknown}"));
    }
}
