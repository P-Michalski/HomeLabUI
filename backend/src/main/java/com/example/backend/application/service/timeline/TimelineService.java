package com.example.backend.application.service.timeline;

import com.example.backend.application.dto.timeline.TimelineDtos.Bucket;
import com.example.backend.application.dto.timeline.TimelineDtos.Timeline;
import com.example.backend.application.dto.timeline.TimelineDtos.TimelineEvent;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.audit.AuditCategory;
import com.example.backend.domain.audit.AuditEvent;
import com.example.backend.domain.audit.AuditEventRepository;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.problems.Problem;
import com.example.backend.domain.problems.ProblemRepository;
import com.example.backend.domain.user.Role;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Joins what HomeLabUI already records into one time-ordered stream: problems starting, ending and being acknowledged,
 * and the audit log (sign-ins, actions, installed updates, automations, changes). Nothing new is stored. Users see
 * their own problems and their own audit entries; administrators see everyone's audit entries, as on the audit page.
 */
@Service
@RequiredArgsConstructor
public class TimelineService {
    static final Duration MAX_RANGE = Duration.ofDays(31);
    private static final String UNREACHABLE = "UNREACHABLE";
    static final int MAX_EVENTS = 500;
    /** Audit entries read for one range; the problem log is read whole for the range. */
    static final int MAX_AUDIT = 5000;
    static final int BUCKETS = 48;
    private static final List<String> TONES = List.of("info", "good", "warning", "bad");

    private final ProblemRepository problems;
    private final AuditEventRepository audit;
    private final IntegrationSecurityService securityService;

    @Transactional(readOnly = true)
    public Timeline timeline(User user, Instant from, Instant to, Set<String> kinds, UUID integrationId) {
        if (!from.isBefore(to)) {
            throw new IllegalStateException("The start of the range must be before its end.");
        }
        if (Duration.between(from, to).compareTo(MAX_RANGE) > 0) {
            throw new IllegalStateException("The range may be at most 31 days.");
        }
        Map<String, UUID> integrationIds = securityService.getAllowedIntegrationsForUser(user).stream()
                .collect(Collectors.toMap(Integration::getName, Integration::getId, (a, b) -> a));
        List<TimelineEvent> events = Stream.concat(
                        problems.findTouchedBetween(user.getId(), from, to).stream().flatMap(problem -> fromProblem(problem, from, to)),
                        audit.findAll(auditFilter(user, from, to), PageRequest.of(0, MAX_AUDIT, Sort.by(Sort.Direction.DESC, "createdAt")))
                                .stream().map(event -> fromAudit(event, integrationIds::get)))
                .filter(event -> kinds == null || kinds.isEmpty() || kinds.contains(event.kind()))
                .filter(event -> integrationId == null || integrationId.equals(event.integrationId()))
                .sorted(Comparator.comparing(TimelineEvent::time).reversed().thenComparing(TimelineEvent::id))
                .toList();
        boolean truncated = events.size() > MAX_EVENTS;
        return new Timeline(from, to, truncated ? events.subList(0, MAX_EVENTS) : events, truncated, buckets(events, from, to));
    }

    /** The strip above the list: every event of the range counts, also those cut from the list. */
    static List<Bucket> buckets(List<TimelineEvent> events, Instant from, Instant to) {
        long size = Math.max(1, Duration.between(from, to).toMillis() / BUCKETS);
        long[] counts = new long[BUCKETS];
        String[] tones = new String[BUCKETS];
        for (TimelineEvent event : events) {
            int index = (int) Math.min(BUCKETS - 1, Duration.between(from, event.time()).toMillis() / size);
            if (index < 0) continue;
            counts[index]++;
            if (tones[index] == null || TONES.indexOf(event.tone()) > TONES.indexOf(tones[index])) tones[index] = event.tone();
        }
        List<Bucket> buckets = new ArrayList<>();
        for (int i = 0; i < BUCKETS; i++) {
            buckets.add(new Bucket(from.plusMillis(i * size), i == BUCKETS - 1 ? to : from.plusMillis((i + 1) * size), counts[i], tones[i]));
        }
        return buckets;
    }

    private static Specification<AuditEvent> auditFilter(User user, Instant from, Instant to) {
        Specification<AuditEvent> inRange = (root, query, cb) -> cb.and(cb.greaterThanOrEqualTo(root.get("createdAt"), from),
                cb.lessThan(root.get("createdAt"), to));
        if (user.getRole() == Role.ADMIN) return inRange;
        return inRange.and((root, query, cb) -> cb.equal(root.get("userId"), user.getId()));
    }

    /** A problem gives up to three events: when it started, was acknowledged and ended, each if it falls in the range. */
    static Stream<TimelineEvent> fromProblem(Problem problem, Instant from, Instant to) {
        String tone = "warning".equals(problem.getSeverity()) ? "warning" : "bad";
        String detail = problem.getDetail();
        String title = UNREACHABLE.equals(problem.getSource()) || UNREACHABLE.equals(problem.getTitle()) ? "Not responding" : problem.getTitle();
        List<TimelineEvent> events = new ArrayList<>();
        if (within(problem.getFirstSeen(), from, to)) {
            events.add(new TimelineEvent("p" + problem.getId() + "s", problem.getFirstSeen(), "PROBLEM_STARTED", tone, title, detail,
                    problem.getIntegrationId(), problem.getIntegrationName(), null));
        }
        if (within(problem.getAcknowledgedAt(), from, to)) {
            events.add(new TimelineEvent("p" + problem.getId() + "a", problem.getAcknowledgedAt(), "PROBLEM_ACKNOWLEDGED", "info", title,
                    detail, problem.getIntegrationId(), problem.getIntegrationName(), null));
        }
        if (within(problem.getResolvedAt(), from, to)) {
            events.add(new TimelineEvent("p" + problem.getId() + "e", problem.getResolvedAt(), "PROBLEM_ENDED", "good", title,
                    lasted(problem.getFirstSeen(), problem.getResolvedAt()), problem.getIntegrationId(), problem.getIntegrationName(), null));
        }
        return events.stream();
    }

    /** "Lasted 2 h 5 min", in English like other texts from the backend; the page translates it. */
    static String lasted(Instant start, Instant end) {
        long minutes = Math.max(1, Duration.between(start, end).toMinutes());
        if (minutes < 60) return "Lasted " + minutes + " min";
        long hours = minutes / 60;
        if (hours < 48) return "Lasted " + hours + " h " + (minutes % 60) + " min";
        return "Lasted " + (hours / 24) + " days";
    }

    static TimelineEvent fromAudit(AuditEvent event, Function<String, UUID> integrationByName) {
        AuditAction action = event.getAction();
        String kind = switch (action) {
            case WIDGET_ACTION -> "ACTION";
            case UPDATE_INSTALLED -> "UPDATE";
            case AUTOMATION_SAVED, AUTOMATION_DELETED, AUTOMATION_RUN -> "AUTOMATION";
            default -> switch (action.category()) {
                case AUTH -> "SIGN_IN";
                case ACCOUNT -> "ACCOUNT";
                case INTEGRATION -> "INTEGRATION";
                case DASHBOARD -> "DASHBOARD";
                default -> "ADMIN";
            };
        };
        boolean failedSignIn = action == AuditAction.LOGIN_FAILED || action == AuditAction.LOGIN_MFA_FAILED;
        String tone = !event.isSuccess() || failedSignIn ? "bad" : action == AuditAction.UPDATE_INSTALLED ? "good" : "info";
        // Actions on an integration name it as their target, which lets them be filtered by integration.
        UUID integrationId = event.getCategory() == AuditCategory.AUTH || event.getCategory() == AuditCategory.ACCOUNT || event.getTarget() == null
                ? null : integrationByName.apply(event.getTarget());
        return new TimelineEvent("a" + event.getId(), event.getCreatedAt(), kind, tone, action.name(), event.getDetails(), integrationId,
                integrationId == null ? null : event.getTarget(), event.getUsername());
    }

    private static boolean within(Instant time, Instant from, Instant to) {
        return time != null && !time.isBefore(from) && time.isBefore(to);
    }
}
