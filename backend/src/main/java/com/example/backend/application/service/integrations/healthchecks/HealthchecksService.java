package com.example.backend.application.service.integrations.healthchecks;

import com.example.backend.application.dto.integrations.healthchecks.HealthchecksDtos.Check;
import com.example.backend.application.dto.integrations.healthchecks.HealthchecksDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.*;
import java.util.regex.Pattern;

import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Healthchecks (healthchecks.io, or a self-hosted instance): the cron jobs and scheduled tasks that ping it, and
 * whether they did on time. Reads the Management API v3 with a project API key, sent in X-Api-Key.
 * <p>
 * A check's UUID is also its ping address, so whoever knows it can ping the check and hide a failing job. The UUID is
 * therefore never passed on: checks are identified by a one-way hash of it, which the backend recomputes to find
 * the check when it is paused or resumed. A read-only key gives no UUIDs at all, only Healthchecks' own unique key,
 * and cannot pause anything.
 */
@Service
@RequiredArgsConstructor
public class HealthchecksService {
    private static final String SERVICE_NAME = "Healthchecks";
    private static final Set<String> ACTIONS = Set.of("pause", "resume");
    private static final Pattern ID = Pattern.compile("[0-9a-f]{20,64}");
    private static final List<String> STATUS_ORDER = List.of("down", "grace", "new", "up", "paused");

    private final IntegrationHttpClientFactory httpClients;

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    private List<Map<String, Object>> rawChecks(Integration integration) {
        return children(ApiResponses.getObject(SERVICE_NAME, client(integration), "/api/v3/checks/"), "checks");
    }

    public void testConnection(Integration integration) {
        rawChecks(integration);
    }

    public Overview getOverview(Integration integration) {
        return toOverview(getChecks(integration));
    }

    public List<Check> getChecks(Integration integration) {
        return toChecks(rawChecks(integration));
    }

    /** Pauses or resumes one check. Needs the project's full API key; a read-only key is refused by Healthchecks. */
    public void control(Integration integration, String action, String id) {
        if (!ACTIONS.contains(action)) {
            throw new IllegalStateException("Unsupported action: " + action);
        }
        if (id == null || !ID.matcher(id).matches()) {
            throw new IllegalStateException("That is not a Healthchecks check.");
        }
        Map<String, Object> check = rawChecks(integration).stream().filter(raw -> id.equals(idOf(raw))).findFirst()
                .orElseThrow(() -> new IllegalStateException("Healthchecks has no such check any more."));
        String uuid = text(check, "uuid");
        if (uuid == null) {
            throw new IntegrationCallException("Pausing and resuming checks needs the project's full API key, not the read-only one.",
                    IntegrationCallException.Reason.FORBIDDEN);
        }
        ApiResponses.guarded(SERVICE_NAME, () -> client(integration).post().uri("/api/v3/checks/{uuid}/{action}", uuid, action)
                .contentType(MediaType.APPLICATION_JSON).body(Map.of()).retrieve().toBodilessEntity());
    }

    /** The hash that stands for a check's UUID, or Healthchecks' unique key when the key is read-only. */
    static String idOf(Map<String, Object> check) {
        String uuid = text(check, "uuid");
        if (uuid == null) return text(check, "unique_key");
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(("homelabui:" + uuid).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash, 0, 16);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    static List<Check> toChecks(List<Map<String, Object>> checks) {
        return checks.stream().map(check -> {
            String tags = text(check, "tags");
            return new Check(idOf(check), text(check, "name"), blankToNull(text(check, "desc")),
                    tags == null || tags.isBlank() ? List.of() : List.of(tags.trim().split("\\s+")),
                    Objects.requireNonNullElse(text(check, "status"), "new"), Boolean.TRUE.equals(check.get("started")),
                    ApiResponses.epochSeconds(text(check, "last_ping")), ApiResponses.epochSeconds(text(check, "next_ping")),
                    check.get("timeout") instanceof Number timeout ? timeout.longValue() : null,
                    blankToNull(text(check, "schedule")), blankToNull(text(check, "tz")),
                    check.get("grace") instanceof Number grace ? grace.longValue() : 0,
                    check.get("n_pings") instanceof Number pings ? pings.longValue() : 0,
                    check.get("uuid") != null);
        })
                // Problems first, then by name.
                .sorted(Comparator.comparingInt((Check check) -> rank(check.status())).thenComparing(Check::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private static int rank(String status) {
        int index = STATUS_ORDER.indexOf(status);
        return index < 0 ? STATUS_ORDER.size() : index;
    }

    static Overview toOverview(List<Check> checks) {
        return new Overview(checks.size(), count(checks, "up"), count(checks, "grace"), count(checks, "down"), count(checks, "paused"),
                count(checks, "new"), checks.stream().filter(Check::running).count());
    }

    private static long count(List<Check> checks, String status) {
        return checks.stream().filter(check -> status.equals(check.status())).count();
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
