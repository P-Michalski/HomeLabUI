package com.example.backend.application.service;

import com.example.backend.application.dto.problems.ProblemDtos.CheckedSource;
import com.example.backend.application.dto.problems.ProblemDtos.ProblemResponse;
import com.example.backend.application.dto.problems.ProblemDtos.Report;
import com.example.backend.application.dto.problems.ProblemDtos.SyncRequest;
import com.example.backend.domain.problems.Problem;
import com.example.backend.domain.problems.ProblemRepository;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Keeps each user's problem log. The browser checks the integrations (it already knows how to read every
 * widget) and sends what it found; this service turns those snapshots into a history: new problems open,
 * known ones get a fresh "last seen", and ones a working source no longer reports are closed.
 */
@Service
public class ProblemLogService {
    static final int HISTORY_LIMIT = 500;
    private static final Set<String> SEVERITIES = Set.of("bad", "warning");

    private final ProblemRepository repository;
    private final Clock clock;

    @Autowired
    public ProblemLogService(ProblemRepository repository) {
        this(repository, Clock.systemUTC());
    }

    /** For tests, which need to move time forward. */
    ProblemLogService(ProblemRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    /** Records one check and returns every open problem, acknowledged or not. */
    @Transactional
    public List<ProblemResponse> sync(UUID userId, SyncRequest request) {
        Instant now = clock.instant();
        Map<String, Problem> open = repository.findByUserIdAndResolvedAtIsNull(userId).stream()
                .collect(Collectors.toMap(Problem::getFingerprint, Function.identity(), (a, b) -> a));

        Set<String> reported = new HashSet<>();
        for (Report report : request.problems()) {
            if (!reported.add(report.fingerprint())) continue;
            Problem problem = open.get(report.fingerprint());
            if (problem == null) {
                problem = Problem.builder()
                        .userId(userId)
                        .fingerprint(report.fingerprint())
                        .firstSeen(now)
                        .build();
                open.put(report.fingerprint(), problem);
            }
            problem.setIntegrationId(report.integrationId());
            problem.setIntegrationName(cut(report.integrationName(), 100));
            problem.setSource(report.source());
            problem.setSeverity(SEVERITIES.contains(report.severity()) ? report.severity() : "warning");
            problem.setTitle(cut(report.title(), 500));
            problem.setDetail(cut(report.detail(), 1000));
            problem.setLastSeen(now);
        }

        Set<String> checked = request.checked().stream()
                .map(source -> key(source.integrationId(), source.source()))
                .collect(Collectors.toSet());
        Set<UUID> known = new HashSet<>(request.knownIntegrations());
        for (Problem problem : open.values()) {
            if (reported.contains(problem.getFingerprint())) continue;
            boolean sourceAnswered = checked.contains(key(problem.getIntegrationId(), problem.getSource()));
            boolean integrationGone = problem.getIntegrationId() == null || !known.contains(problem.getIntegrationId());
            if (sourceAnswered || integrationGone) {
                problem.setResolvedAt(now);
            }
        }

        repository.saveAll(open.values());
        return open.values().stream()
                .filter(problem -> problem.getResolvedAt() == null)
                .sorted(Comparator.comparing(Problem::getFirstSeen).reversed())
                .map(ProblemResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ProblemResponse> open(UUID userId) {
        return repository.findByUserIdAndResolvedAtIsNull(userId).stream()
                .sorted(Comparator.comparing(Problem::getFirstSeen).reversed())
                .map(ProblemResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<ProblemResponse> history(UUID userId) {
        return repository.findByUserIdAndResolvedAtIsNotNullOrderByResolvedAtDesc(userId, PageRequest.of(0, HISTORY_LIMIT)).stream()
                .map(ProblemResponse::from)
                .toList();
    }

    /** Accepted problems stop counting as new while they keep happening. */
    @Transactional
    public ProblemResponse acknowledge(UUID userId, Long id, boolean acknowledged) {
        Problem problem = repository.findByIdAndUserId(id, userId)
                .orElseThrow(() -> new ResourceNotFoundException("Problem not found"));
        problem.setAcknowledgedAt(acknowledged ? clock.instant() : null);
        return ProblemResponse.from(repository.save(problem));
    }

    @Transactional
    public int acknowledgeAllOpen(UUID userId) {
        Instant now = clock.instant();
        List<Problem> open = repository.findByUserIdAndResolvedAtIsNull(userId).stream()
                .filter(problem -> problem.getAcknowledgedAt() == null)
                .toList();
        open.forEach(problem -> problem.setAcknowledgedAt(now));
        repository.saveAll(open);
        return open.size();
    }

    @Transactional
    public int clearHistory(UUID userId) {
        return repository.deleteResolved(userId);
    }

    private static String key(UUID integrationId, String source) {
        return integrationId + "|" + source;
    }

    private static String cut(String text, int max) {
        return text == null || text.length() <= max ? text : text.substring(0, max - 1) + "…";
    }
}
