package com.example.backend.application.service.integrations.backrest;

import com.example.backend.application.dto.integrations.backrest.BackrestDtos.Backup;
import com.example.backend.application.dto.integrations.backrest.BackrestDtos.Overview;
import com.example.backend.application.dto.integrations.backrest.BackrestDtos.Plan;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.util.*;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Backrest, the web interface for restic: backup plans, their repositories, and how recent backups went. Backrest's
 * API is Connect RPC, so every call is a POST of JSON to /v1.Backrest/&lt;Method&gt;. With users configured it accepts
 * HTTP Basic auth; without them no login is needed. Numbers come as strings (protobuf int64) and are parsed here.
 */
@Service
@RequiredArgsConstructor
public class BackrestService {
    private static final String SERVICE_NAME = "Backrest";
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };
    /** Most recent backups listed across plans. */
    static final int RECENT = 30;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> rpc(Integration integration, String method, Object body) {
        RestClient client = httpClients.getRestClientBuilder(integration).build();
        return ApiResponses.guarded(SERVICE_NAME, () -> Objects.requireNonNullElse(client.post().uri("/v1.Backrest/" + method)
                .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().body(OBJECT), Map.of()));
    }

    public void testConnection(Integration integration) {
        rpc(integration, "GetConfig", Map.of());
    }

    public Overview getOverview(Integration integration) {
        Map<String, Object> config = rpc(integration, "GetConfig", Map.of());
        return toOverview(text(config, "instance"), children(config, "repos").size(), toPlans(config, rpc(integration, "GetSummaryDashboard", Map.of())));
    }

    public List<Plan> getPlans(Integration integration) {
        return toPlans(rpc(integration, "GetConfig", Map.of()), rpc(integration, "GetSummaryDashboard", Map.of()));
    }

    public List<Backup> getBackups(Integration integration) {
        Map<String, Object> config = rpc(integration, "GetConfig", Map.of());
        return toBackups(config, rpc(integration, "GetSummaryDashboard", Map.of()));
    }

    /**
     * Starts a backup of one plan now. Backrest answers only when the backup ends, so a long one outlasts the
     * request; that is fine, it keeps running and the plans widget shows it.
     */
    public void backupNow(Integration integration, String planId) {
        boolean known = planId != null && children(rpc(integration, "GetConfig", Map.of()), "plans").stream()
                .anyMatch(plan -> planId.equals(text(plan, "id")));
        if (!known) throw new IllegalStateException("Backrest has no such plan.");
        try {
            rpc(integration, "Backup", Map.of("value", planId));
        } catch (ResourceAccessException e) {
            // Timed out waiting for the end of the backup, which goes on in Backrest.
        }
    }

    static List<Plan> toPlans(Map<String, Object> config, Map<String, Object> summary) {
        Map<String, Map<String, Object>> summaries = new HashMap<>();
        for (Map<String, Object> plan : children(summary, "planSummaries")) summaries.put(text(plan, "id"), plan);
        return children(config, "plans").stream().map(plan -> {
            Map<String, Object> stats = summaries.getOrDefault(text(plan, "id"), Map.of());
            List<Backup> recent = recentOf(text(plan, "id"), text(plan, "repo"), stats);
            Backup last = recent.isEmpty() ? null : recent.get(0);
            return new Plan(text(plan, "id"), text(plan, "repo"), last == null ? "NONE" : last.status(),
                    last == null ? null : last.at(), last == null ? null : last.durationMs(), last == null ? null : last.bytesAdded(),
                    positive(number(stats, "nextBackupTimeMs")), schedule(child(plan, "schedule")),
                    number(stats, "backupsSuccessLast30days"), number(stats, "backupsWarningLast30days"),
                    number(stats, "backupsFailed30days"), number(stats, "bytesAddedLast30days"));
        })
                // Failing plans first, then by name.
                .sorted(Comparator.comparingInt((Plan plan) -> rank(plan.status())).thenComparing(Plan::id, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    static List<Backup> toBackups(Map<String, Object> config, Map<String, Object> summary) {
        Map<String, String> repoOf = new HashMap<>();
        for (Map<String, Object> plan : children(config, "plans")) repoOf.put(text(plan, "id"), text(plan, "repo"));
        return children(summary, "planSummaries").stream()
                .flatMap(plan -> recentOf(text(plan, "id"), repoOf.get(text(plan, "id")), plan).stream())
                .sorted(Comparator.comparingLong(Backup::at).reversed())
                .limit(RECENT)
                .toList();
    }

    static Overview toOverview(String instance, long repos, List<Plan> plans) {
        Plan latest = plans.stream().filter(plan -> plan.lastBackupAt() != null).max(Comparator.comparingLong(Plan::lastBackupAt)).orElse(null);
        Long next = plans.stream().map(Plan::nextBackupAt).filter(Objects::nonNull).min(Long::compare).orElse(null);
        return new Overview(instance, plans.size(), repos, plans.stream().filter(plan -> "ERROR".equals(plan.status())).count(),
                latest == null ? null : latest.lastBackupAt(), latest == null ? "NONE" : latest.status(), next,
                plans.stream().mapToLong(Plan::bytesAdded30Days).sum(),
                plans.stream().mapToLong(plan -> plan.successes30Days() + plan.warnings30Days() + plan.failures30Days()).sum(),
                plans.stream().mapToLong(Plan::failures30Days).sum());
    }

    /** The plan's recent backups from the summary's parallel arrays, newest first. */
    @SuppressWarnings("unchecked")
    private static List<Backup> recentOf(String plan, String repo, Map<String, Object> stats) {
        Map<String, Object> recent = child(stats, "recentBackups");
        List<Object> times = recent.get("timestampMs") instanceof List<?> list ? (List<Object>) list : List.of();
        List<Backup> backups = new ArrayList<>();
        for (int i = 0; i < times.size(); i++) {
            backups.add(new Backup(plan, repo, parse(times.get(i)), status(at(recent, "status", i)),
                    parse(at(recent, "durationMs", i)), parse(at(recent, "bytesAdded", i))));
        }
        backups.sort(Comparator.comparingLong(Backup::at).reversed());
        return backups;
    }

    private static Object at(Map<String, Object> arrays, String key, int index) {
        return arrays.get(key) instanceof List<?> list && index < list.size() ? list.get(index) : null;
    }

    /** STATUS_SUCCESS → SUCCESS; in-progress and pending runs are RUNNING, both kinds of cancel are CANCELLED. */
    static String status(Object raw) {
        String status = raw == null ? "" : raw.toString().replace("STATUS_", "");
        return switch (status) {
            case "SUCCESS", "WARNING", "ERROR" -> status;
            case "INPROGRESS", "PENDING" -> "RUNNING";
            case "USER_CANCELLED", "SYSTEM_CANCELLED" -> "CANCELLED";
            default -> "NONE";
        };
    }

    private static String schedule(Map<String, Object> schedule) {
        if (schedule.isEmpty() || Boolean.TRUE.equals(schedule.get("disabled"))) return null;
        if (text(schedule, "cron") != null) return text(schedule, "cron");
        long hours = parse(schedule.get("maxFrequencyHours"));
        if (hours > 0) return "every " + hours + "h";
        long days = parse(schedule.get("maxFrequencyDays"));
        return days > 0 ? "every " + days + "d" : null;
    }

    private static int rank(String status) {
        return switch (status) {
            case "ERROR" -> 0;
            case "WARNING" -> 1;
            case "NONE" -> 2;
            default -> 3;
        };
    }

    private static long number(Map<String, Object> map, String key) {
        return parse(map.get(key));
    }

    private static Long positive(long value) {
        return value > 0 ? value : null;
    }

    /** Protobuf int64 values arrive as strings. */
    static long parse(Object value) {
        if (value instanceof Number number) return number.longValue();
        if (value == null) return 0;
        try {
            return Long.parseLong(value.toString());
        } catch (NumberFormatException e) {
            return 0;
        }
    }
}
