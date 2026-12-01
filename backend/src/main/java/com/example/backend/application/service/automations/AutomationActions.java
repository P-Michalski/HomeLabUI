package com.example.backend.application.service.automations;

import com.example.backend.application.service.agents.AgentReports;
import com.example.backend.application.service.agents.AgentService;
import com.example.backend.domain.agents.Agent;
import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.integrations.homeassistant.HomeAssistantService;
import com.example.backend.application.service.integrations.portainer.PortainerService;
import com.example.backend.application.service.integrations.proxmox.ProxmoxService;
import com.example.backend.application.service.integrations.upsnap.UpSnapService;
import com.example.backend.application.service.live.LiveHub;
import com.example.backend.application.service.live.WidgetDataFetcher;
import com.example.backend.application.service.notifications.NotificationSender;
import com.example.backend.domain.automations.AutomationActionType;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.WidgetType;
import com.example.backend.domain.notifications.NotificationChannel;
import com.example.backend.domain.notifications.NotificationChannelRepository;
import com.example.backend.domain.user.User;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * What automations can do. Actions on integrations go through the same adapter code as the widget buttons, so they
 * are checked the same way: the command must be one the widget offers, and the owner needs the execute permission
 * for the integration, both when the automation is saved and every time it runs.
 */
@Component
public class AutomationActions {
    /** The integration type each action needs, and the widget whose button does the same thing. */
    private record Binding(IntegrationType integration, WidgetType widget, Set<String> commands) {
    }

    private static final Map<AutomationActionType, Binding> BINDINGS = Map.of(
            AutomationActionType.PROXMOX_GUEST_POWER, new Binding(IntegrationType.PROXMOX, WidgetType.PROXMOX_GUESTS, Set.of("start", "shutdown", "stop", "reboot")),
            AutomationActionType.UPSNAP_POWER, new Binding(IntegrationType.UPSNAP, WidgetType.UPSNAP_DEVICES, Set.of("wake", "shutdown", "reboot", "sleep")),
            AutomationActionType.PORTAINER_CONTAINER, new Binding(IntegrationType.PORTAINER, WidgetType.PORTAINER_CONTAINERS, Set.of("start", "stop", "restart")),
            AutomationActionType.PIHOLE_BLOCKING, new Binding(IntegrationType.PIHOLE, WidgetType.PIHOLE_BLOCKING, Set.of("disable", "enable")),
            AutomationActionType.HOME_ASSISTANT_AUTOMATION, new Binding(IntegrationType.HOME_ASSISTANT, WidgetType.HOME_ASSISTANT_AUTOMATIONS, Set.of("run", "enable", "disable")),
            AutomationActionType.AGENT_SERVICE, new Binding(IntegrationType.AGENT, WidgetType.AGENT_SERVICES, Set.of("start", "stop", "restart")),
            AutomationActionType.AGENT_CONTAINER, new Binding(IntegrationType.AGENT, WidgetType.AGENT_CONTAINERS, Set.of("start", "stop", "restart")));

    /** What a problem or schedule fills into a notification's text. */
    public record Context(String reason, Map<String, String> values) {
        String fill(String template) {
            String text = template == null ? "" : template;
            for (Map.Entry<String, String> value : values.entrySet()) {
                text = text.replace("{" + value.getKey() + "}", value.getValue() == null ? "" : value.getValue());
            }
            return text;
        }
    }

    private final IntegrationRepository integrations;
    private final IntegrationSecurityService security;
    private final WidgetDataFetcher fetcher;
    private final LiveHub liveHub;
    private final NotificationChannelRepository channels;
    private final NotificationSender sender;
    private final ProxmoxService proxmox;
    private final UpSnapService upSnap;
    private final PortainerService portainer;
    private final HomeAssistantService homeAssistant;
    private final AgentService agents;

    @Value("${app.frontend-url:http://localhost:4200}")
    private String frontendUrl = "http://localhost:4200";

    public AutomationActions(IntegrationRepository integrations, IntegrationSecurityService security, WidgetDataFetcher fetcher,
                             @Lazy LiveHub liveHub, NotificationChannelRepository channels, NotificationSender sender,
                             ProxmoxService proxmox, UpSnapService upSnap, PortainerService portainer, HomeAssistantService homeAssistant,
                             AgentService agents) {
        this.integrations = integrations;
        this.security = security;
        this.fetcher = fetcher;
        this.liveHub = liveHub;
        this.channels = channels;
        this.sender = sender;
        this.proxmox = proxmox;
        this.upSnap = upSnap;
        this.portainer = portainer;
        this.homeAssistant = homeAssistant;
        this.agents = agents;
    }

    static AutomationActionType typeOf(Map<String, Object> action) {
        try {
            return AutomationActionType.valueOf(String.valueOf(action.get("type")));
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("Unknown action: " + action.get("type"));
        }
    }

    static String text(Map<String, Object> action, String key) {
        Object value = action.get(key);
        return value == null ? null : String.valueOf(value).trim();
    }

    /** Checks an action before it is saved. */
    public void validate(User owner, Map<String, Object> action) {
        AutomationActionType type = typeOf(action);
        if (type == AutomationActionType.NOTIFY) {
            String message = text(action, "message");
            if (message == null || message.isEmpty() || message.length() > 1000) {
                throw new IllegalStateException("A notification needs a message of up to 1000 characters.");
            }
            return;
        }
        Binding binding = BINDINGS.get(type);
        integrationFor(owner, action, binding);
        String command = text(action, "command");
        if (!binding.commands().contains(command)) {
            throw new IllegalStateException("That command is not available for this action.");
        }
        if (type != AutomationActionType.PIHOLE_BLOCKING && (text(action, "target") == null || text(action, "target").isEmpty())) {
            throw new IllegalStateException("Choose what the action should act on.");
        }
        if (type == AutomationActionType.PIHOLE_BLOCKING && "disable".equals(command)) {
            long minutes = minutes(action);
            if (minutes < 1 || minutes > 1440) {
                throw new IllegalStateException("Blocking can be turned off for 1 to 1440 minutes.");
            }
        }
    }

    private static long minutes(Map<String, Object> action) {
        Object value = action.get("minutes");
        try {
            return value instanceof Number number ? number.longValue() : Long.parseLong(String.valueOf(value));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    private Integration integrationFor(User owner, Map<String, Object> action, Binding binding) {
        UUID integrationId;
        try {
            integrationId = UUID.fromString(String.valueOf(action.get("integrationId")));
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("Choose an integration for the action.");
        }
        Integration integration = integrations.findById(integrationId)
                .orElseThrow(() -> new IllegalStateException("The integration of this action no longer exists."));
        if (integration.getType() != binding.integration()) {
            throw new IllegalStateException("This action needs a " + binding.integration() + " integration.");
        }
        security.verifyCanExecute(owner, integrationId);
        return integration;
    }

    /** Runs one action and returns what happened, for the run history. Failures are thrown. */
    public String run(User owner, Map<String, Object> action, Context context) {
        AutomationActionType type = typeOf(action);
        if (type == AutomationActionType.NOTIFY) {
            return notify(owner, context.fill(text(action, "message")), context);
        }
        Binding binding = BINDINGS.get(type);
        Integration integration = integrationFor(owner, action, binding);
        String command = text(action, "command");
        if (!binding.commands().contains(command)) {
            throw new IllegalStateException("That command is not available for this action.");
        }
        String target = text(action, "target");
        DashboardWidget widget = DashboardWidget.builder().userId(owner.getId()).integration(integration).type(binding.widget()).settings(Map.of()).build();

        String adapterAction = command;
        Map<String, Object> params = new HashMap<>();
        switch (type) {
            case PROXMOX_GUEST_POWER -> {
                adapterAction = "GUEST_POWER";
                params.put("vmid", target);
                params.put("command", command);
            }
            case UPSNAP_POWER -> params.put("deviceId", target);
            case PORTAINER_CONTAINER -> {
                String[] parts = target == null ? new String[0] : target.split(":", 2);
                if (parts.length != 2) throw new IllegalStateException("Choose the container again.");
                params.put("endpointId", Long.parseLong(parts[0]));
                params.put("containerId", parts[1]);
            }
            case PIHOLE_BLOCKING -> {
                adapterAction = "set-blocking";
                params.put("enabled", "enable".equals(command));
                if ("disable".equals(command)) params.put("seconds", minutes(action) * 60);
            }
            case HOME_ASSISTANT_AUTOMATION -> params.put("entityId", target);
            case AGENT_SERVICE, AGENT_CONTAINER -> {
                adapterAction = type == AutomationActionType.AGENT_SERVICE ? "service" : "container";
                params.put("command", command);
                params.put("name", target);
            }
            default -> throw new IllegalStateException("Unknown action: " + type);
        }
        fetcher.adapterFor(widget).executeAction(widget, integration, adapterAction, params);
        liveHub.afterAction(integration.getId());
        String label = text(action, "targetLabel");
        return type + " " + command + (label != null ? " " + label : target != null ? " " + target : "") + " on " + integration.getName();
    }

    private String notify(User owner, String text, Context context) {
        List<NotificationChannel> targets = channels.findByUserIdAndEnabledTrue(owner.getId());
        if (targets.isEmpty()) {
            throw new IllegalStateException("There are no notification channels turned on. Add one on the Notifications page.");
        }
        NotificationSender.Message message = new NotificationSender.Message("automation", "HomeLabUI: " + context.values().getOrDefault("automation", ""),
                text, frontendUrl.replaceAll("/+$", "") + "/automations", Map.of("reason", context.reason()));
        int sent = 0;
        StringBuilder failures = new StringBuilder();
        for (NotificationChannel channel : targets) {
            try {
                sender.send(channel, message);
                channel.setLastSent(Instant.now());
                channel.setLastError(null);
                sent++;
            } catch (RuntimeException e) {
                channel.setLastError(e.getMessage() == null ? "failed" : e.getMessage().substring(0, Math.min(500, e.getMessage().length())));
                failures.append(channel.getName()).append(": ").append(e.getMessage()).append("; ");
            }
            channels.save(channel);
        }
        if (sent == 0) {
            throw new IllegalStateException("No channel took the message. " + failures);
        }
        return "notified " + sent + " of " + targets.size() + " channels" + (failures.isEmpty() ? "" : " (" + failures + ")");
    }

    /** Services or containers the host allows controlling, from the agent's latest report. */
    private List<WidgetOptionDto> agentTargets(AutomationActionType type, Integration integration) {
        Agent agent = agents.forIntegration(integration.getId());
        Map<String, Object> report = agent.getReport() == null ? Map.of() : agent.getReport();
        List<String> allowed = agent.getAllowed() == null ? List.of() : agent.getAllowed();
        if (type == AutomationActionType.AGENT_SERVICE) {
            return AgentReports.services(report, allowed).stream().filter(AgentReports.ServiceInfo::controllable)
                    .map(service -> new WidgetOptionDto(service.name(), service.name())).toList();
        }
        return AgentReports.containers(report, allowed).stream().filter(AgentReports.ContainerInfo::controllable)
                .map(container -> new WidgetOptionDto(container.name(), container.name() + (container.image() == null ? "" : " (" + container.image() + ")"))).toList();
    }

    /** What an action can act on, for the editor's list: VMs, devices, containers or Home Assistant automations. */
    public List<WidgetOptionDto> targets(User owner, AutomationActionType type, UUID integrationId) {
        Binding binding = BINDINGS.get(type);
        if (binding == null || type == AutomationActionType.PIHOLE_BLOCKING) {
            return List.of();
        }
        Integration integration = integrationFor(owner, Map.of("integrationId", integrationId.toString()), binding);
        return switch (type) {
            case PROXMOX_GUEST_POWER -> proxmox.getGuests(integration).stream()
                    .map(guest -> new WidgetOptionDto(String.valueOf(guest.vmid()), guest.name() + " (" + guest.vmid() + ", " + guest.node() + ")"))
                    .toList();
            case UPSNAP_POWER -> upSnap.getDeviceOptions(integration);
            case PORTAINER_CONTAINER -> portainer.getContainers(integration).stream()
                    .map(container -> new WidgetOptionDto(container.endpointId() + ":" + container.id(), container.name() + " (" + container.environment() + ")"))
                    .toList();
            case HOME_ASSISTANT_AUTOMATION -> homeAssistant.getAutomations(integration).stream()
                    .map(automation -> new WidgetOptionDto(automation.entityId(), automation.name()))
                    .toList();
            case AGENT_SERVICE, AGENT_CONTAINER -> agentTargets(type, integration);
            default -> List.of();
        };
    }
}
