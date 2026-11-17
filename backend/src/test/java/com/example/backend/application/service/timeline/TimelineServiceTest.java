package com.example.backend.application.service.timeline;

import com.example.backend.application.dto.timeline.TimelineDtos.Timeline;
import com.example.backend.application.dto.timeline.TimelineDtos.TimelineEvent;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.audit.AuditEvent;
import com.example.backend.domain.audit.AuditEventRepository;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.problems.Problem;
import com.example.backend.domain.problems.ProblemRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class TimelineServiceTest {
    private static final Instant NOON = Instant.parse("2026-11-15T12:00:00Z");
    private final ProblemRepository problems = mock(ProblemRepository.class);
    private final AuditEventRepository audit = mock(AuditEventRepository.class);
    private final IntegrationSecurityService security = mock(IntegrationSecurityService.class);
    private final TimelineService service = new TimelineService(problems, audit, security);
    private final User user = User.builder().id(UUID.randomUUID()).role(Role.USER).build();
    private final Integration wud = Integration.builder().id(UUID.randomUUID()).name("What's Up Docker").type(IntegrationType.WHATS_UP_DOCKER).build();

    private Problem problem(Instant first, Instant acknowledged, Instant resolved) {
        return Problem.builder().id(7L).userId(user.getId()).integrationId(wud.getId()).integrationName(wud.getName()).severity("bad")
                .title("stack-miniflux-db-1").detail("Restarting").firstSeen(first).lastSeen(first).acknowledgedAt(acknowledged).resolvedAt(resolved).build();
    }

    private AuditEvent auditEvent(AuditAction action, boolean success, String target, Instant at) {
        return AuditEvent.builder().id(UUID.randomUUID()).createdAt(at).userId(user.getId()).username("admin").category(action.category())
                .action(action).success(success).target(target).details("details").build();
    }

    @SuppressWarnings("unchecked")
    private void given(List<Problem> problemList, List<AuditEvent> auditList) {
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(wud));
        when(problems.findTouchedBetween(any(), any(), any())).thenReturn(problemList);
        when(audit.findAll(any(Specification.class), any(Pageable.class))).thenReturn(new PageImpl<>(auditList));
    }

    @Test
    void joinsProblemsAndTheAuditLogNewestFirst() {
        given(List.of(problem(NOON.minusSeconds(3600), NOON.minusSeconds(1800), NOON.minusSeconds(600))),
                List.of(auditEvent(AuditAction.UPDATE_INSTALLED, true, "What's Up Docker", NOON.minusSeconds(3700)),
                        auditEvent(AuditAction.LOGIN_FAILED, false, null, NOON.minusSeconds(60))));

        Timeline timeline = service.timeline(user, NOON.minusSeconds(7200), NOON, Set.of(), null);

        assertThat(timeline.events()).extracting(TimelineEvent::kind)
                .containsExactly("SIGN_IN", "PROBLEM_ENDED", "PROBLEM_ACKNOWLEDGED", "PROBLEM_STARTED", "UPDATE");
        assertThat(timeline.events()).extracting(TimelineEvent::tone).containsExactly("bad", "good", "info", "bad", "good");
        assertThat(timeline.events().get(1).detail()).isEqualTo("Lasted 50 min");
        // An action on an integration is linked to it, so the integration filter finds it.
        assertThat(timeline.events().get(4).integrationId()).isEqualTo(wud.getId());
    }

    @Test
    void leavesOutTheEndsOfAProblemOutsideTheRange() {
        given(List.of(problem(NOON.minusSeconds(86_400 * 3), null, NOON.minusSeconds(60))), List.of());

        Timeline timeline = service.timeline(user, NOON.minusSeconds(3600), NOON, Set.of(), null);

        assertThat(timeline.events()).extracting(TimelineEvent::kind).containsExactly("PROBLEM_ENDED");
        assertThat(timeline.events().get(0).detail()).isEqualTo("Lasted 2 days");
    }

    @Test
    void theStripCountsEveryEventAndNamesUnreachableProblems() {
        Problem unreachable = Problem.builder().id(9L).userId(user.getId()).integrationId(wud.getId()).integrationName(wud.getName()).severity("bad")
                .source("UNREACHABLE").title("UNREACHABLE").detail("Cannot reach What's Up Docker.").firstSeen(NOON.minusSeconds(100)).lastSeen(NOON).build();
        given(List.of(unreachable), List.of(auditEvent(AuditAction.LOGIN, true, null, NOON.minusSeconds(7100))));

        Timeline timeline = service.timeline(user, NOON.minusSeconds(7200), NOON, Set.of(), null);

        assertThat(timeline.events().get(0).title()).isEqualTo("Not responding");
        assertThat(timeline.buckets()).hasSize(48);
        assertThat(timeline.buckets().get(0).count()).isEqualTo(1);
        assertThat(timeline.buckets().get(0).tone()).isEqualTo("info");
        assertThat(timeline.buckets().get(47).tone()).isEqualTo("bad");
        assertThat(timeline.buckets().get(47).end()).isEqualTo(NOON);
    }

    @Test
    void filtersByKindAndIntegration() {
        given(List.of(problem(NOON.minusSeconds(600), null, null)),
                List.of(auditEvent(AuditAction.LOGIN, true, null, NOON.minusSeconds(60))));

        assertThat(service.timeline(user, NOON.minusSeconds(3600), NOON, Set.of("SIGN_IN"), null).events()).extracting(TimelineEvent::kind)
                .containsExactly("SIGN_IN");
        assertThat(service.timeline(user, NOON.minusSeconds(3600), NOON, Set.of(), wud.getId()).events()).extracting(TimelineEvent::kind)
                .containsExactly("PROBLEM_STARTED");
    }

    @Test
    void refusesRangesThatAreBackwardsOrTooLong() {
        assertThatThrownBy(() -> service.timeline(user, NOON, NOON.minusSeconds(1), Set.of(), null)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> service.timeline(user, NOON.minusSeconds(86_400L * 40), NOON, Set.of(), null)).hasMessageContaining("31 days");
    }
}
