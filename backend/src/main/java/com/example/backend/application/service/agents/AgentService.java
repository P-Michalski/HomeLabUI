package com.example.backend.application.service.agents;

import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.integrations.IntegrationService;
import com.example.backend.domain.agents.Agent;
import com.example.backend.domain.agents.AgentRepository;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationAuthType;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.integration.IntegrationType;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.function.Predicate;

/**
 * Agents: adding one (an integration of type AGENT with a one-time code), the agent trading that code for its own
 * token, and the reports it sends. Codes and tokens are stored only as SHA-256 hashes.
 */
@Service
public class AgentService {
    /** How often agents report. */
    public static final int REPORT_INTERVAL_SECONDS = 30;
    /** An agent counts as online while its last report is younger than this: about three missed reports. */
    public static final Duration ONLINE = Duration.ofSeconds(100);
    static final Duration CODE_VALID = Duration.ofHours(1);
    private static final String CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final AgentRepository agents;
    private final IntegrationRepository integrations;
    private final IntegrationService integrationService;
    private final AuditService audit;
    private final Clock clock = Clock.systemUTC();

    /**
     * IntegrationService is lazy: through the widget fetcher it depends on every adapter, and so on AgentAdapter,
     * which depends on this service. It is only needed to remove an agent.
     */
    public AgentService(AgentRepository agents, IntegrationRepository integrations, @Lazy IntegrationService integrationService, AuditService audit) {
        this.agents = agents;
        this.integrations = integrations;
        this.integrationService = integrationService;
        this.audit = audit;
    }

    public record AgentView(UUID id, UUID integrationId, String name, String hostname, String os, String arch, String version,
                            boolean enrolled, boolean online, Instant lastSeenAt, String lastAddress, Instant codeExpiresAt,
                            List<String> allowed, Double cpuPercent, Double memoryPercent, Double diskPercent,
                            Integer problems) {
    }

    /** A new code; shown once, together with the command that uses it. */
    public record Code(AgentView agent, String code, Instant expiresAt) {
    }

    public record EnrollRequest(String code, String hostname, String os, String arch, String version) {
    }

    public record Enrolled(String token, String name, int interval) {
    }

    public static boolean online(Agent agent, Instant now) {
        return agent.getLastSeenAt() != null && agent.getLastSeenAt().isAfter(now.minus(ONLINE));
    }

    @Transactional
    public Code create(String name) {
        String trimmed = name == null ? "" : name.trim();
        if (trimmed.isEmpty() || trimmed.length() > 100) {
            throw new IllegalStateException("Give the agent a name of up to 100 characters.");
        }
        Integration integration = integrations.save(Integration.builder()
                .name(trimmed)
                .type(IntegrationType.AGENT)
                .url("agent://not-installed")
                .authType(IntegrationAuthType.NONE)
                .settings(new HashMap<>())
                .isActive(true)
                .build());
        Agent agent = Agent.builder().id(UUID.randomUUID()).integration(integration).createdAt(clock.instant()).build();
        String code = newCode(agent);
        agents.save(agent);
        audit.record(AuditAction.AGENT_CREATED, true, trimmed, null);
        return new Code(view(agent), code, agent.getEnrollmentExpiresAt());
    }

    /** A new one-time code for an agent, to install it again (on a new host or after reinstalling the host). */
    @Transactional
    public Code renewCode(UUID id) {
        Agent agent = find(id);
        String code = newCode(agent);
        agents.save(agent);
        return new Code(view(agent), code, agent.getEnrollmentExpiresAt());
    }

    private String newCode(Agent agent) {
        StringBuilder code = new StringBuilder();
        for (int i = 0; i < 8; i++) {
            if (i == 4) code.append('-');
            code.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
        }
        agent.setEnrollmentCodeHash(sha256(code.toString()));
        agent.setEnrollmentExpiresAt(clock.instant().plus(CODE_VALID));
        return code.toString();
    }

    /**
     * The agent trades its one-time code for a token of its own. A new token replaces the old one, so a reinstalled
     * host takes over and the old installation stops being accepted.
     */
    @Transactional
    public Optional<Enrolled> enroll(EnrollRequest request) {
        if (request.code() == null) return Optional.empty();
        Optional<Agent> found = agents.findByEnrollmentCodeHash(sha256(request.code().trim().toUpperCase(Locale.ROOT)));
        if (found.isEmpty() || found.get().getEnrollmentExpiresAt() == null || found.get().getEnrollmentExpiresAt().isBefore(clock.instant())) {
            audit.recordFor(null, "agent", AuditAction.AGENT_ENROLLED, false, request.hostname(), "unknown or expired code");
            return Optional.empty();
        }
        Agent agent = found.get();
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        agent.setTokenHash(sha256(token));
        agent.setEnrollmentCodeHash(null);
        agent.setEnrollmentExpiresAt(null);
        agent.setEnrolledAt(clock.instant());
        agent.setHostname(cut(request.hostname(), 255));
        agent.setOs(cut(request.os(), 255));
        agent.setArch(cut(request.arch(), 20));
        agent.setVersion(cut(request.version(), 40));
        agent.getIntegration().setUrl(cut("agent://" + Objects.requireNonNullElse(request.hostname(), "host"), 255));
        agents.save(agent);
        audit.recordFor(null, "agent", AuditAction.AGENT_ENROLLED, true, agent.getIntegration().getName(), request.hostname());
        return Optional.of(new Enrolled(token, agent.getIntegration().getName(), REPORT_INTERVAL_SECONDS));
    }

    @Transactional(readOnly = true)
    public Optional<Agent> authenticate(String token) {
        if (token == null || token.isBlank()) return Optional.empty();
        return agents.findByTokenHash(sha256(token.trim()));
    }

    /**
     * Stores a report. The agent is loaded again in this transaction, so only the report's columns are written and a
     * scan or an inventory stored meanwhile is kept.
     */
    @Transactional
    public void report(Agent authenticated, Map<String, Object> report, String address) {
        Agent agent = agents.findById(authenticated.getId()).orElseThrow();
        agent.setReport(report);
        agent.setLastSeenAt(clock.instant());
        agent.setLastAddress(cut(address, 64));
        agent.setHostname(cut(AgentReports.text(report, "hostname"), 255));
        agent.setOs(cut(AgentReports.text(report, "os"), 255));
        agent.setArch(cut(AgentReports.text(report, "arch"), 20));
        agent.setVersion(cut(AgentReports.text(report, "version"), 40));
        agent.setAllowed(AgentReports.strings(report.get("allowed")).stream().limit(200).map(entry -> cut(entry, 210)).toList());
    }

    /** Stores the inventory; its packages are scanned for vulnerabilities on the next round. */
    @Transactional
    public void inventory(Agent authenticated, Map<String, Object> inventory) {
        Agent agent = agents.findById(authenticated.getId()).orElseThrow();
        agent.setInventory(inventory);
        agent.setInventoryAt(clock.instant());
        agent.setVulnerabilitiesAt(null);
    }

    @Transactional(readOnly = true)
    public List<AgentView> list() {
        return agents.findAllByOrderByCreatedAtAsc().stream().map(this::view).toList();
    }

    /**
     * An agent that can be asked to update itself to the version this HomeLabUI hands out. Whether the host allows
     * it and the agent is online is checked when the command is sent.
     */
    @Transactional(readOnly = true)
    public Agent forUpdate(UUID id, String version, Predicate<String> hasProgramFor) {
        Agent agent = find(id);
        // Read here, as the caller works outside this transaction.
        String name = agent.getIntegration().getName();
        if (version == null) {
            throw new IllegalStateException("This HomeLabUI has no agent version to hand out.");
        }
        if (version.equals(agent.getVersion())) {
            throw new IllegalStateException("The agent on " + name + " already runs " + version + ".");
        }
        if (!hasProgramFor.test(agent.getArch())) {
            throw new IllegalStateException("This HomeLabUI has no agent for " + agent.getArch() + ".");
        }
        return agent;
    }

    @Transactional
    public void remove(UUID id) {
        Agent agent = find(id);
        String name = agent.getIntegration().getName();
        integrationService.deleteIntegration(agent.getIntegration().getId());
        audit.record(AuditAction.AGENT_REMOVED, true, name, agent.getHostname());
    }

    @Transactional(readOnly = true)
    public Agent forIntegration(UUID integrationId) {
        return agents.findByIntegrationId(integrationId)
                .orElseThrow(() -> new IllegalStateException("This integration has no agent. Add agents on the Agents page."));
    }

    Agent find(UUID id) {
        return agents.findById(id).orElseThrow(() -> new IllegalStateException("There is no such agent."));
    }

    private AgentView view(Agent agent) {
        Map<String, Object> report = agent.getReport() == null ? Map.of() : agent.getReport();
        Map<String, Double> metrics = AgentReports.metrics(report);
        Instant now = clock.instant();
        boolean codeValid = agent.getEnrollmentExpiresAt() != null && agent.getEnrollmentExpiresAt().isAfter(now);
        return new AgentView(agent.getId(), agent.getIntegration().getId(), agent.getIntegration().getName(), agent.getHostname(), agent.getOs(),
                agent.getArch(), agent.getVersion(), agent.getTokenHash() != null, online(agent, now), agent.getLastSeenAt(), agent.getLastAddress(),
                codeValid ? agent.getEnrollmentExpiresAt() : null, agent.getAllowed() == null ? List.of() : agent.getAllowed(),
                metrics.get("cpu"), metrics.get("memory"), metrics.get("disk"),
                agent.getReport() == null ? null : AgentReports.problems(report).size());
    }

    static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String cut(String value, int length) {
        return value == null ? null : value.length() <= length ? value : value.substring(0, length);
    }
}
