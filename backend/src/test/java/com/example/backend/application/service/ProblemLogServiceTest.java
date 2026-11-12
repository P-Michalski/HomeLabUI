package com.example.backend.application.service;

import com.example.backend.application.dto.problems.ProblemDtos.CheckedSource;
import com.example.backend.application.dto.problems.ProblemDtos.ProblemResponse;
import com.example.backend.application.dto.problems.ProblemDtos.Report;
import com.example.backend.application.dto.problems.ProblemDtos.SyncRequest;
import com.example.backend.domain.problems.Problem;
import com.example.backend.domain.problems.ProblemRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class ProblemLogServiceTest {
    private static final UUID USER = UUID.randomUUID();
    private static final UUID KUMA = UUID.randomUUID();
    private static final UUID PROMETHEUS = UUID.randomUUID();

    private final List<Problem> rows = new ArrayList<>();
    private final AtomicLong ids = new AtomicLong();
    private Instant now = Instant.parse("2026-11-11T10:00:00Z");
    private ProblemLogService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        ProblemRepository repository = mock(ProblemRepository.class);
        when(repository.findByUserIdAndResolvedAtIsNull(USER))
                .thenAnswer(i -> rows.stream().filter(p -> p.getResolvedAt() == null).toList());
        when(repository.saveAll(any(Iterable.class))).thenAnswer(i -> {
            for (Problem problem : (Iterable<Problem>) i.getArgument(0)) {
                if (problem.getId() == null) {
                    problem.setId(ids.incrementAndGet());
                    rows.add(problem);
                }
            }
            return null;
        });
        when(repository.findByIdAndUserId(anyLong(), any())).thenAnswer(i ->
                rows.stream().filter(p -> p.getId().equals(i.getArgument(0))).findFirst());
        when(repository.save(any(Problem.class))).thenAnswer(i -> i.getArgument(0));
        service = new ProblemLogService(repository, new Clock() {
            public ZoneOffset getZone() { return ZoneOffset.UTC; }
            public Clock withZone(java.time.ZoneId zone) { return this; }
            public Instant instant() { return now; }
        });
    }

    private static Report kumaDown() {
        return new Report(KUMA + "|UPTIME_KUMA_PROBLEMS|Missing service", KUMA, "Uptime Kuma", "UPTIME_KUMA_PROBLEMS", "bad", "Missing service", "DOWN");
    }

    private static SyncRequest check(List<Report> problems, List<CheckedSource> checked) {
        return new SyncRequest(problems, checked, List.of(KUMA, PROMETHEUS));
    }

    private static final List<CheckedSource> KUMA_ANSWERED = List.of(new CheckedSource(KUMA, "UPTIME_KUMA_PROBLEMS"));

    @Test
    void aProblemOpensOnceAndKeepsItsFirstSeenTime() {
        service.sync(USER, check(List.of(kumaDown()), KUMA_ANSWERED));
        now = now.plusSeconds(30);
        List<ProblemResponse> open = service.sync(USER, check(List.of(kumaDown()), KUMA_ANSWERED));

        assertEquals(1, open.size());
        assertEquals(1, rows.size());
        assertEquals(Instant.parse("2026-11-11T10:00:00Z"), open.get(0).firstSeen());
        assertEquals(Instant.parse("2026-11-11T10:00:30Z"), open.get(0).lastSeen());
    }

    @Test
    void aProblemClosesWhenItsSourceAnswersWithoutIt() {
        service.sync(USER, check(List.of(kumaDown()), KUMA_ANSWERED));
        now = now.plusSeconds(60);
        List<ProblemResponse> open = service.sync(USER, check(List.of(), KUMA_ANSWERED));

        assertTrue(open.isEmpty());
        assertEquals(now, rows.get(0).getResolvedAt());
    }

    @Test
    void aProblemStaysOpenWhileItsSourceCannotBeChecked() {
        service.sync(USER, check(List.of(kumaDown()), KUMA_ANSWERED));
        List<ProblemResponse> open = service.sync(USER, check(List.of(), List.of()));

        assertEquals(1, open.size());
        assertNull(rows.get(0).getResolvedAt());
    }

    @Test
    void anAcceptedProblemStaysAcceptedWhileItContinuesAndReopensAsNewAfterItStops() {
        service.sync(USER, check(List.of(kumaDown()), KUMA_ANSWERED));
        service.acknowledge(USER, rows.get(0).getId(), true);
        now = now.plusSeconds(30);
        List<ProblemResponse> still = service.sync(USER, check(List.of(kumaDown()), KUMA_ANSWERED));
        assertNotNull(still.get(0).acknowledgedAt());

        now = now.plusSeconds(30);
        service.sync(USER, check(List.of(), KUMA_ANSWERED));
        now = now.plusSeconds(30);
        List<ProblemResponse> back = service.sync(USER, check(List.of(kumaDown()), KUMA_ANSWERED));

        assertEquals(2, rows.size());
        assertNull(back.get(0).acknowledgedAt());
        assertNotNull(rows.get(0).getResolvedAt());
    }

    @Test
    void problemsOfARemovedIntegrationClose() {
        service.sync(USER, check(List.of(kumaDown()), KUMA_ANSWERED));
        service.sync(USER, new SyncRequest(List.of(), List.of(), List.of(PROMETHEUS)));

        assertNotNull(rows.get(0).getResolvedAt());
    }

    @Test
    void acknowledgingAnotherUsersProblemIsNotFound() {
        assertThrows(RuntimeException.class, () -> service.acknowledge(USER, 99L, true));
    }
}
