package com.example.backend.application.service.agents;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.MetricHistoryService;
import com.example.backend.application.dto.integrations.metrics.MetricHistory.Metric;
import com.example.backend.application.service.problems.ProblemSources;
import com.example.backend.domain.agents.Agent;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * Agents as an integration: their widgets read the latest report from the database instead of calling a service,
 * and their buttons become commands the agent picks up.
 */
@Component
@RequiredArgsConstructor
public class AgentAdapter implements IntegrationAdapter {
    public static final String PROBLEM_SOURCE = "AGENT";
    private static final List<Metric> HISTORY = List.of(new Metric("cpu", "CPU"), new Metric("memory", "Memory"), new Metric("disk", "Fullest disk"));
    private static final Set<String> VERBS = Set.of("start", "stop", "restart");

    private final AgentService agents;
    private final AgentCommands commands;
    private final MetricHistoryService metricHistory;
    private final Clock clock = Clock.systemUTC();

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.AGENT;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        if (widget.getType() == com.example.backend.domain.integrations.widget.WidgetType.AGENT_HISTORY) {
            return metricHistory.getHistory(integration.getId(), MetricHistoryService.period(widget), HISTORY);
        }
        // The inventory and the scan change rarely; they are shown also while the agent is down.
        if (widget.getType() == com.example.backend.domain.integrations.widget.WidgetType.AGENT_INVENTORY) {
            Agent agent = agents.forIntegration(integration.getId());
            return Objects.requireNonNullElse((Object) AgentReports.inventory(agent.getInventory(), agent.getInventoryAt()), Map.of("pending", true));
        }
        if (widget.getType() == com.example.backend.domain.integrations.widget.WidgetType.AGENT_VULNERABILITIES) {
            Agent agent = agents.forIntegration(integration.getId());
            return Objects.requireNonNullElse((Object) agent.getVulnerabilities(), Map.of("pending", true));
        }
        Agent agent = reporting(integration);
        Map<String, Object> report = agent.getReport();
        List<String> allowed = agent.getAllowed() == null ? List.of() : agent.getAllowed();
        return switch (widget.getType()) {
            case AGENT_OVERVIEW -> AgentReports.overview(report);
            case AGENT_DISKS -> AgentReports.disks(report);
            case AGENT_NETWORK -> AgentReports.network(report);
            case AGENT_CONTAINERS -> AgentReports.containers(report, allowed);
            case AGENT_SERVICES -> AgentReports.services(report, allowed);
            case AGENT_UPDATES -> AgentReports.updates(report, allowed);
            // Empty when the host has no ZFS, no smartctl or is no Proxmox node: the widget says so.
            case AGENT_ZFS -> AgentReports.pools(report);
            case AGENT_DISK_HEALTH -> AgentReports.diskHealth(report);
            case AGENT_PROXMOX -> java.util.Objects.requireNonNullElse(AgentReports.proxmox(report),
                    new AgentReports.ProxmoxInfo(null, null, List.of(), null, null, List.of()));
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        Agent agent = agents.forIntegration(integration.getId());
        String command = params == null ? null : String.valueOf(params.getOrDefault("command", ""));
        String name = params == null || params.get("name") == null ? null : String.valueOf(params.get("name"));
        switch (action) {
            case "service", "container" -> {
                if (!VERBS.contains(command) || name == null || name.isBlank()) {
                    throw new IllegalStateException("Choose start, stop or restart and what to act on.");
                }
                commands.run(agent, action + "." + command, name, requestedBy());
            }
            case "reboot" -> commands.run(agent, "reboot", null, requestedBy());
            case "refresh-updates" -> commands.run(agent, "updates.refresh", null, requestedBy());
            default -> throw new IllegalStateException("Unsupported action: " + action);
        }
    }

    private static String requestedBy() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        return authentication == null ? "automation" : authentication.getName();
    }

    @Override
    public void testConnection(Integration integration) {
        reporting(integration);
    }

    @Override
    public Optional<List<ProblemSources.Found>> problems(Integration integration) {
        Agent agent = reporting(integration);
        List<ProblemSources.Found> found = new java.util.ArrayList<>(AgentReports.problems(agent.getReport()));
        found.addAll(AgentReports.vulnerabilityProblems(agent.getVulnerabilities(),
                Objects.requireNonNullElse(AgentReports.text(agent.getReport(), "hostname"), integration.getName())));
        return Optional.of(found);
    }

    @Override
    public String problemSource() {
        return PROBLEM_SOURCE;
    }

    @Override
    public Map<String, Double> collectMetrics(Integration integration) {
        return AgentReports.metrics(reporting(integration).getReport());
    }

    /** The agent, when it reports; otherwise the reason it cannot be shown, which also counts as the host being down. */
    private Agent reporting(Integration integration) {
        Agent agent = agents.forIntegration(integration.getId());
        if (agent.getTokenHash() == null) {
            throw new IntegrationCallException("The agent is not installed yet. Copy the install command from the Agents page.",
                    IntegrationCallException.Reason.UNREACHABLE);
        }
        Instant now = clock.instant();
        if (agent.getReport() == null || !AgentService.online(agent, now)) {
            String since = agent.getLastSeenAt() == null ? "yet" : "for " + ago(Duration.between(agent.getLastSeenAt(), now));
            throw new IntegrationCallException("The agent on " + integration.getName() + " has not reported " + since + ". The host may be down or unreachable.",
                    IntegrationCallException.Reason.UNREACHABLE);
        }
        return agent;
    }

    static String ago(Duration duration) {
        long minutes = duration.toMinutes();
        if (minutes < 2) return duration.toSeconds() + " seconds";
        if (minutes < 120) return minutes + " minutes";
        if (minutes < 48 * 60) return duration.toHours() + " hours";
        return duration.toDays() + " days";
    }
}
