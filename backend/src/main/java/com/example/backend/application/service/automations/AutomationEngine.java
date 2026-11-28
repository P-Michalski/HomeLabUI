package com.example.backend.application.service.automations;

import com.example.backend.application.dto.problems.ProblemDtos.ProblemResponse;
import com.example.backend.application.service.ProblemLogService;
import com.example.backend.application.service.problems.IntegrationWatcher;
import com.example.backend.domain.automations.Automation;
import com.example.backend.domain.automations.AutomationRepository;
import com.example.backend.domain.automations.AutomationTrigger;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Decides when automations run.
 * <p>
 * Problem triggers look, after every background check, for problems that appeared or stopped since the check
 * before. Schedules are checked every minute.
 * Automations run on their own threads, so a slow service never delays the checks.
 */
@Slf4j
@Component
public class AutomationEngine {
    private final AutomationRepository automations;
    private final AutomationService service;
    private final ProblemLogService problemLog;
    private final Clock clock;
    private final ZoneId zone;
    /** When the previous background check finished; null until the first one after a start. */
    private volatile Instant lastCheck;
    private final ExecutorService pool = Executors.newFixedThreadPool(2, runnable -> {
        Thread thread = new Thread(runnable, "automations");
        thread.setDaemon(true);
        return thread;
    });

    @org.springframework.beans.factory.annotation.Autowired
    public AutomationEngine(AutomationRepository automations, AutomationService service, ProblemLogService problemLog,
                            IntegrationWatcher watcher, @Value("${homelab.automations.zone:}") String zone) {
        this(automations, service, problemLog, Clock.systemUTC(), zone == null || zone.isBlank() ? ZoneId.systemDefault() : ZoneId.of(zone));
        watcher.addAfterRound(this::afterCheck);
    }

    AutomationEngine(AutomationRepository automations, AutomationService service, ProblemLogService problemLog, Clock clock, ZoneId zone) {
        this.automations = automations;
        this.service = service;
        this.problemLog = problemLog;
        this.clock = clock;
        this.zone = zone;
    }

    /**
     * After each background check: run problem automations for problems that appeared or stopped since the check
     * before. The problem log's own times decide, so an automation created a moment ago reacts to the next problem.
     * The first check after a restart only notes the time, so problems that were already there do not fire.
     */
    void afterCheck() {
        Instant since = lastCheck;
        lastCheck = clock.instant();
        if (since == null) {
            return;
        }
        List<Automation> watching = new java.util.ArrayList<>(automations.findByEnabledTrueAndTriggerType(AutomationTrigger.PROBLEM_OPENED));
        watching.addAll(automations.findByEnabledTrueAndTriggerType(AutomationTrigger.PROBLEM_RESOLVED));
        Map<UUID, List<Automation>> byOwner = watching.stream().collect(Collectors.groupingBy(Automation::getOwnerId));
        byOwner.forEach((owner, rules) -> {
            try {
                boolean opens = rules.stream().anyMatch(rule -> rule.getTriggerType() == AutomationTrigger.PROBLEM_OPENED);
                boolean resolves = rules.stream().anyMatch(rule -> rule.getTriggerType() == AutomationTrigger.PROBLEM_RESOLVED);
                if (opens) {
                    problemLog.open(owner).stream()
                            .filter(problem -> problem.firstSeen() != null && problem.firstSeen().isAfter(since))
                            .forEach(problem -> fire(rules, AutomationTrigger.PROBLEM_OPENED, problem));
                }
                if (resolves) {
                    problemLog.history(owner).stream()
                            .filter(problem -> problem.resolvedAt() != null && problem.resolvedAt().isAfter(since))
                            .forEach(problem -> fire(rules, AutomationTrigger.PROBLEM_RESOLVED, problem));
                }
            } catch (RuntimeException e) {
                log.debug("Could not read the problems of {}: {}", owner, e.getMessage());
            }
        });
    }

    private void fire(List<Automation> rules, AutomationTrigger trigger, ProblemResponse problem) {
        for (Automation rule : rules) {
            if (rule.getTriggerType() == trigger && matches(rule.getTriggerConfig(), problem) && cooledDown(rule)) {
                // Marked at once, so a second problem in the same check does not run it again within the cooldown.
                rule.setLastRunAt(clock.instant());
                String verb = trigger == AutomationTrigger.PROBLEM_OPENED ? "problem appeared" : "problem stopped";
                Map<String, String> values = Map.of(
                        "problem", problem.title() == null ? "" : problem.title(),
                        "integration", problem.integrationName() == null ? "" : problem.integrationName(),
                        "severity", problem.severity() == null ? "" : problem.severity(),
                        "time", ZonedDateTime.now(clock).withZoneSameInstant(zone).truncatedTo(ChronoUnit.MINUTES).toLocalDateTime().toString());
                submit(rule, verb + ": " + problem.integrationName() + " – " + problem.title(), values);
            }
        }
    }

    /** Does a problem fit the trigger's integration, severity and text? */
    static boolean matches(Map<String, Object> config, ProblemResponse problem) {
        Object integration = config.get("integrationId");
        if (integration != null && (problem.integrationId() == null || !problem.integrationId().toString().equals(String.valueOf(integration)))) {
            return false;
        }
        if ("bad".equals(config.get("minSeverity")) && !"bad".equals(problem.severity())) {
            return false;
        }
        Object text = config.get("text");
        if (text != null && !String.valueOf(text).isBlank()) {
            String wanted = String.valueOf(text).toLowerCase(Locale.ROOT);
            String haystack = String.join(" ", nullToEmpty(problem.title()), nullToEmpty(problem.detail()), nullToEmpty(problem.integrationName()),
                    nullToEmpty(problem.source())).toLowerCase(Locale.ROOT);
            return haystack.contains(wanted);
        }
        return true;
    }

    private static String nullToEmpty(String text) {
        return text == null ? "" : text;
    }

    private boolean cooledDown(Automation rule) {
        return rule.getLastRunAt() == null || rule.getLastRunAt().plus(Duration.ofMinutes(rule.getCooldownMinutes())).isBefore(clock.instant());
    }

    /** Every minute: run the schedules due now. */
    @Scheduled(cron = "5 * * * * *")
    public void scheduleTick() {
        ZonedDateTime now = ZonedDateTime.now(clock).withZoneSameInstant(zone);
        for (Automation rule : automations.findByEnabledTrueAndTriggerType(AutomationTrigger.SCHEDULE)) {
            if (due(rule.getTriggerConfig(), rule.getLastRunAt(), now)) {
                submit(rule, "schedule " + rule.getTriggerConfig().get("time"), Map.of("time", now.truncatedTo(ChronoUnit.MINUTES).toLocalDateTime().toString(),
                        "problem", "", "integration", "", "severity", ""));
            }
        }
    }

    /** True in the minute of the schedule's time on one of its days, unless it already ran in that minute. */
    static boolean due(Map<String, Object> config, Instant lastRun, ZonedDateTime now) {
        LocalTime time;
        try {
            time = LocalTime.parse(String.valueOf(config.get("time")));
        } catch (RuntimeException e) {
            return false;
        }
        Set<Integer> days = new HashSet<>();
        if (config.get("days") instanceof Collection<?> chosen) {
            chosen.forEach(day -> days.add(day instanceof Number number ? number.intValue() : Integer.parseInt(String.valueOf(day))));
        }
        if (!days.contains(now.getDayOfWeek().getValue())) return false;
        if (now.getHour() != time.getHour() || now.getMinute() != time.getMinute()) return false;
        return lastRun == null || lastRun.isBefore(now.truncatedTo(ChronoUnit.MINUTES).toInstant());
    }

    private void submit(Automation rule, String reason, Map<String, String> values) {
        pool.submit(() -> {
            try {
                service.run(rule, reason, new HashMap<>(values));
            } catch (RuntimeException e) {
                log.warn("Automation {} failed to run: {}", rule.getId(), e.getMessage());
            }
        });
    }

    @PreDestroy
    void shutdown() {
        pool.shutdown();
    }
}
