package com.example.backend.application.service.automations;

import com.example.backend.application.dto.automations.AutomationDtos.AutomationRequest;
import com.example.backend.application.dto.automations.AutomationDtos.AutomationResponse;
import com.example.backend.application.dto.automations.AutomationDtos.RunResponse;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.automations.Automation;
import com.example.backend.domain.automations.AutomationRepository;
import com.example.backend.domain.automations.AutomationRun;
import com.example.backend.domain.automations.AutomationRunRepository;
import com.example.backend.domain.automations.AutomationTrigger;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Saving, listing and running automations. The engine decides when they run; this class does the running. */
@Slf4j
@Service
public class AutomationService {
    static final int RUNS_KEPT = 50;
    private static final Set<String> SEVERITIES = Set.of("bad", "warning");

    private final AutomationRepository automations;
    private final AutomationRunRepository runs;
    private final AutomationActions actions;
    private final IntegrationSecurityService security;
    private final UserRepository users;
    private final AuditService audit;
    private final Clock clock;

    @Autowired
    public AutomationService(AutomationRepository automations, AutomationRunRepository runs, AutomationActions actions,
                             IntegrationSecurityService security, UserRepository users, AuditService audit) {
        this(automations, runs, actions, security, users, audit, Clock.systemUTC());
    }

    AutomationService(AutomationRepository automations, AutomationRunRepository runs, AutomationActions actions,
                      IntegrationSecurityService security, UserRepository users, AuditService audit, Clock clock) {
        this.automations = automations;
        this.runs = runs;
        this.actions = actions;
        this.security = security;
        this.users = users;
        this.audit = audit;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<AutomationResponse> list(User owner) {
        return automations.findByOwnerIdOrderByCreatedAt(owner.getId()).stream()
                .map(automation -> AutomationResponse.from(automation, lastRun(automation.getId())))
                .toList();
    }

    private RunResponse lastRun(UUID automationId) {
        return runs.findByAutomationIdOrderByStartedAtDesc(automationId, PageRequest.of(0, 1)).stream().findFirst().map(RunResponse::from).orElse(null);
    }

    @Transactional
    public AutomationResponse save(User owner, UUID id, AutomationRequest request) {
        Map<String, Object> trigger = validTrigger(owner, request.triggerType(), request.triggerConfig());
        List<Map<String, Object>> steps = new ArrayList<>();
        for (Map<String, Object> action : request.actions()) {
            actions.validate(owner, action);
            steps.add(new LinkedHashMap<>(action));
        }
        Automation automation = id == null ? Automation.builder().ownerId(owner.getId()).createdAt(clock.instant()).build() : owned(owner, id);
        automation.setName(request.name().trim());
        automation.setEnabled(request.enabled());
        automation.setTriggerType(request.triggerType());
        automation.setTriggerConfig(trigger);
        automation.setActions(steps);
        automation.setCooldownMinutes(request.cooldownMinutes());
        Automation saved = automations.save(automation);
        audit.record(AuditAction.AUTOMATION_SAVED, true, saved.getName(), (id == null ? "created, " : "changed, ") + describe(saved));
        return AutomationResponse.from(saved, lastRun(saved.getId()));
    }

    @Transactional
    public void delete(User owner, UUID id) {
        Automation automation = owned(owner, id);
        automations.delete(automation);
        audit.record(AuditAction.AUTOMATION_DELETED, true, automation.getName(), null);
    }

    @Transactional(readOnly = true)
    public List<RunResponse> history(User owner, UUID id) {
        owned(owner, id);
        return runs.findByAutomationIdOrderByStartedAtDesc(id, PageRequest.of(0, RUNS_KEPT)).stream().map(RunResponse::from).toList();
    }

    /** "Run now" from the page, to try an automation out. Cooldown does not apply. */
    public RunResponse runNow(User owner, UUID id) {
        Automation automation = owned(owner, id);
        return run(automation, "run by hand", Map.of("problem", "(test)", "integration", "(test)", "severity", "", "time", clock.instant().toString()));
    }

    private Automation owned(User owner, UUID id) {
        return automations.findByIdAndOwnerId(id, owner.getId()).orElseThrow(() -> new ResourceNotFoundException("Automation not found"));
    }

    private static String describe(Automation automation) {
        List<String> steps = automation.getActions().stream()
                .map(action -> action.get("type") + (action.get("command") == null ? "" : " " + action.get("command"))).toList();
        return automation.getTriggerType() + " -> " + String.join(", ", steps) + (automation.isEnabled() ? "" : " (off)");
    }

    /** Checks a trigger and keeps only the fields it uses. */
    Map<String, Object> validTrigger(User owner, AutomationTrigger type, Map<String, Object> config) {
        Map<String, Object> clean = new HashMap<>();
        if (type == AutomationTrigger.SCHEDULE) {
            String time = String.valueOf(config.get("time"));
            try {
                LocalTime.parse(time);
            } catch (DateTimeParseException e) {
                throw new IllegalStateException("Give the time as HH:MM.");
            }
            List<Integer> days = new ArrayList<>();
            if (config.get("days") instanceof Collection<?> chosen) {
                for (Object day : chosen) {
                    int number = day instanceof Number n ? n.intValue() : Integer.parseInt(String.valueOf(day));
                    if (number < 1 || number > 7) throw new IllegalStateException("Days are 1 (Monday) to 7 (Sunday).");
                    if (!days.contains(number)) days.add(number);
                }
            }
            if (days.isEmpty()) throw new IllegalStateException("Choose at least one day.");
            days.sort(Integer::compare);
            clean.put("time", LocalTime.parse(time).toString());
            clean.put("days", days);
            return clean;
        }
        Object integrationId = config.get("integrationId");
        if (integrationId != null && !String.valueOf(integrationId).isBlank()) {
            UUID id;
            try {
                id = UUID.fromString(String.valueOf(integrationId));
            } catch (IllegalArgumentException e) {
                throw new IllegalStateException("Unknown integration.");
            }
            security.verifyCanRead(owner, id);
            clean.put("integrationId", id.toString());
        }
        String severity = config.get("minSeverity") == null ? "warning" : String.valueOf(config.get("minSeverity"));
        if (!SEVERITIES.contains(severity)) throw new IllegalStateException("Severity is bad or warning.");
        clean.put("minSeverity", severity);
        Object text = config.get("text");
        if (text != null && !String.valueOf(text).isBlank()) {
            if (String.valueOf(text).length() > 100) throw new IllegalStateException("The text to look for can be up to 100 characters.");
            clean.put("text", String.valueOf(text).trim());
        }
        return clean;
    }

    /**
     * Runs every action in order. A failed action does not stop the ones after it, because they are usually
     * independent (a notification should still go out when a restart fails); the run counts as failed if any did.
     */
    public RunResponse run(Automation automation, String reason, Map<String, String> values) {
        Instant started = clock.instant();
        User owner = users.findById(automation.getOwnerId()).orElse(null);
        List<String> lines = new ArrayList<>();
        boolean success = owner != null;
        if (owner == null) {
            lines.add("The owner of this automation no longer exists.");
        } else {
            Map<String, String> filled = new HashMap<>(values);
            filled.put("automation", automation.getName());
            AutomationActions.Context context = new AutomationActions.Context(reason, filled);
            for (Map<String, Object> action : automation.getActions()) {
                try {
                    lines.add("OK " + actions.run(owner, action, context));
                } catch (RuntimeException e) {
                    success = false;
                    lines.add("FAILED " + action.get("type") + ": " + e.getMessage());
                }
            }
        }
        String details = String.join("\n", lines);
        AutomationRun run = runs.save(AutomationRun.builder()
                .automationId(automation.getId())
                .startedAt(started)
                .reason(cut(reason, 300))
                .success(success)
                .details(cut(details, 2000))
                .build());
        automation.setLastRunAt(started);
        automations.markRun(automation.getId(), started);
        trim(automation.getId());
        audit.recordFor(owner == null ? null : owner.getId(), owner == null ? null : owner.getUsername(), AuditAction.AUTOMATION_RUN, success,
                automation.getName(), cut(reason + " | " + details.replace('\n', ' '), 1000));
        return RunResponse.from(run);
    }

    void trim(UUID automationId) {
        try {
            runs.trim(automationId, RUNS_KEPT);
        } catch (RuntimeException e) {
            log.debug("Could not trim the runs of {}: {}", automationId, e.getMessage());
        }
    }

    private static String cut(String text, int length) {
        return text == null || text.length() <= length ? text : text.substring(0, length);
    }
}
