package com.example.backend.application.service.updates;

import com.example.backend.application.dto.updates.UpdateDtos.IntegrationUpdates;
import com.example.backend.application.dto.updates.UpdateDtos.Update;
import com.example.backend.application.dto.updates.UpdateDtos.UpdateJob;
import com.example.backend.application.dto.updates.UpdateDtos.UpdateReport;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.live.WidgetDataFetcher;
import com.example.backend.application.service.updates.UpdateSources.Found;
import com.example.backend.application.service.updates.UpdateSources.Source;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;

/**
 * Collects the pending updates of every integration the user may read, from the widget data those integrations
 * already serve (see UpdateSources), so the update center and the dashboards share one cache and one call to each
 * service. Installing goes through the integration's own widget action, with the execute permission and an audit entry.
 */
@Service
public class UpdateCenterService {
    /** Updates change slowly; a dashboard showing the same widget keeps the data fresher anyway. */
    static final Duration MAX_AGE = Duration.ofMinutes(5);
    static final Duration FRESH = Duration.ofSeconds(15);
    private static final Duration DEADLINE = Duration.ofSeconds(25);

    private final IntegrationSecurityService securityService;
    private final WidgetDataFetcher fetcher;
    private final JsonMapper jsonMapper;
    private final AuditService audit;
    private final Clock clock;
    private final ExecutorService pool = Executors.newFixedThreadPool(8, runnable -> {
        Thread thread = new Thread(runnable, "update-center");
        thread.setDaemon(true);
        return thread;
    });

    @Autowired
    public UpdateCenterService(IntegrationSecurityService securityService, WidgetDataFetcher fetcher, JsonMapper jsonMapper, AuditService audit) {
        this(securityService, fetcher, jsonMapper, audit, Clock.systemUTC());
    }

    UpdateCenterService(IntegrationSecurityService securityService, WidgetDataFetcher fetcher, JsonMapper jsonMapper, AuditService audit, Clock clock) {
        this.securityService = securityService;
        this.fetcher = fetcher;
        this.jsonMapper = jsonMapper;
        this.audit = audit;
        this.clock = clock;
    }

    private record Read(List<Found> found, String error) {
    }

    /** How long an install is followed, and how often the service is asked whether the update is gone. */
    static final Duration FOLLOW_FOR = Duration.ofMinutes(10);
    static final Duration FOLLOW_EVERY = Duration.ofSeconds(15);
    private final Map<UUID, UpdateJob> jobs = new ConcurrentHashMap<>();
    private final Map<UUID, UUID> owners = new ConcurrentHashMap<>();

    public UpdateReport report(User user, boolean fresh) {
        List<Integration> integrations = securityService.getAllowedIntegrationsForUser(user).stream()
                .filter(integration -> !UpdateSources.of(integration.getType()).isEmpty())
                .sorted(Comparator.comparing(Integration::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
        Map<Integration, Future<Read>> running = new LinkedHashMap<>();
        for (Integration integration : integrations) {
            running.put(integration, pool.submit(() -> read(user, integration, fresh ? FRESH : MAX_AGE)));
        }
        long deadline = clock.millis() + DEADLINE.toMillis();
        List<IntegrationUpdates> result = new ArrayList<>();
        for (Map.Entry<Integration, Future<Read>> entry : running.entrySet()) {
            Integration integration = entry.getKey();
            Read read;
            try {
                read = entry.getValue().get(Math.max(1, deadline - clock.millis()), TimeUnit.MILLISECONDS);
            } catch (TimeoutException e) {
                read = new Read(List.of(), "The service did not answer in time.");
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            } catch (ExecutionException e) {
                read = new Read(List.of(), "The updates could not be read.");
            }
            result.add(new IntegrationUpdates(integration.getId(), integration.getName(), integration.getType().name(),
                    read.error() == null ? "CHECKED" : "FAILED", read.error(), canExecute(user, integration),
                    read.found().stream().map(UpdateCenterService::toDto).toList()));
        }
        // Integrations with updates first; within them, the order of the rules.
        result.sort(Comparator.comparing((IntegrationUpdates updates) -> updates.updates().isEmpty()).thenComparing(updates -> !"FAILED".equals(updates.state())));
        List<Update> all = result.stream().flatMap(updates -> updates.updates().stream()).toList();
        return new UpdateReport(clock.instant(), all.size(), all.stream().filter(Update::important).count(),
                result.stream().filter(IntegrationUpdates::canInstall).flatMap(updates -> updates.updates().stream()).filter(Update::installable).count(),
                result);
    }

    static Update toDto(Found found) {
        return new Update(found.key(), found.kind(), found.target(), found.current(), found.available(), found.important(), found.notesUrl(),
                found.action() != null, found.detail(), found.howTo());
    }

    /**
     * Starts installing one update and returns at once; the install runs in the background and is followed until the
     * service stops reporting the update. The key must name an installable update the integration reports right now.
     */
    public UpdateJob install(User user, UUID integrationId, String key) {
        securityService.verifyCanExecute(user, integrationId);
        Integration integration = securityService.getAllowedIntegrationsForUser(user).stream()
                .filter(candidate -> candidate.getId().equals(integrationId)).findFirst()
                .orElseThrow(() -> new AccessDeniedException("You do not have any access to this integration."));
        for (Source source : UpdateSources.of(integration.getType())) {
            DashboardWidget widget = widget(user, integration, source);
            Optional<Found> update = found(source, fetcher.data(widget, FRESH)).stream().filter(item -> item.key().equals(key)).findFirst();
            if (update.isEmpty()) continue;
            Found found = update.get();
            if (found.action() == null) {
                throw new IllegalStateException("This update cannot be installed from HomeLabUI. Install it in the service itself.");
            }
            if (jobs.values().stream().anyMatch(job -> job.integrationId().equals(integrationId) && job.key().equals(key) && "RUNNING".equals(job.state()))) {
                throw new IllegalStateException("This update is already being installed.");
            }
            UpdateJob job = new UpdateJob(UUID.randomUUID(), integrationId, integration.getName(), key, found.target(), found.current(),
                    found.available(), "RUNNING", null, clock.instant(), null);
            remember(user, job);
            pool.submit(() -> run(user, integration, source, found, job));
            return job;
        }
        throw new IllegalStateException("This update is not pending any more. Refresh the list.");
    }

    /** Runs the action, then reads the updates again until this one is gone or the wait is over. */
    private void run(User user, Integration integration, Source source, Found found, UpdateJob job) {
        DashboardWidget widget = widget(user, integration, source);
        String details = found.target() + ": " + Objects.toString(found.current(), "?") + " → " + Objects.toString(found.available(), "?");
        try {
            fetcher.adapterFor(widget).executeAction(widget, integration, found.action(), new HashMap<>(found.params()));
        } catch (RuntimeException e) {
            String message = e instanceof IllegalStateException ? e.getMessage() : "The service refused the update.";
            finish(user, job, "FAILED", message);
            audit.recordFor(user, AuditAction.UPDATE_INSTALLED, false, integration.getName(), details + " | " + message);
            return;
        }
        audit.recordFor(user, AuditAction.UPDATE_INSTALLED, true, integration.getName(), details);
        Instant giveUp = clock.instant().plus(FOLLOW_FOR);
        while (clock.instant().isBefore(giveUp)) {
            fetcher.forgetIntegration(integration.getId());
            try {
                Object data = fetcher.data(widget, Duration.ZERO);
                if (found(source, data).stream().noneMatch(item -> item.key().equals(found.key()))) {
                    finish(user, job, "DONE", null);
                    return;
                }
            } catch (RuntimeException e) {
                // A service that restarts to finish its update does not answer for a while; keep waiting.
            }
            if (!pause(FOLLOW_EVERY)) return;
        }
        finish(user, job, "ACCEPTED", "The service took the update but still reports it. It may be installing, or need a restart.");
    }

    private boolean pause(Duration duration) {
        try {
            Thread.sleep(duration.toMillis());
            return true;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    private void remember(User user, UpdateJob job) {
        jobs.put(job.id(), job);
        owners.put(job.id(), user.getId());
        // Only the last day of jobs is kept, and at most 200.
        Instant oldest = clock.instant().minus(Duration.ofDays(1));
        jobs.values().removeIf(old -> old.startedAt().isBefore(oldest) && !"RUNNING".equals(old.state()));
        while (jobs.size() > 200) {
            jobs.values().stream().filter(old -> !"RUNNING".equals(old.state())).min(Comparator.comparing(UpdateJob::startedAt))
                    .ifPresentOrElse(old -> jobs.remove(old.id()), () -> jobs.clear());
        }
    }

    private void finish(User user, UpdateJob job, String state, String message) {
        jobs.put(job.id(), new UpdateJob(job.id(), job.integrationId(), job.integrationName(), job.key(), job.target(), job.from(), job.to(),
                state, message, job.startedAt(), clock.instant()));
    }

    /** The user's installs of the last day, newest first. */
    public List<UpdateJob> jobs(User user) {
        return jobs.values().stream().filter(job -> user.getId().equals(owners.get(job.id())))
                .sorted(Comparator.comparing(UpdateJob::startedAt).reversed()).toList();
    }

    private Read read(User user, Integration integration, Duration maxAge) {
        List<Found> found = new ArrayList<>();
        for (Source source : UpdateSources.of(integration.getType())) {
            WidgetDataFetcher.Result result = fetcher.result(widget(user, integration, source), maxAge);
            if (result.error() != null) {
                // Messages of IllegalStateException (IntegrationCallException is one) are meant for the user.
                return new Read(List.of(), result.error() instanceof IllegalStateException ? result.error().getMessage() : "The updates could not be read.");
            }
            try {
                found.addAll(found(source, result.data()));
            } catch (IllegalStateException e) {
                // A rule that can tell the data is incomplete says why, instead of reporting "up to date".
                return new Read(List.of(), e.getMessage());
            }
        }
        return new Read(found, null);
    }

    private List<Found> found(Source source, Object data) {
        return source.read().apply(jsonMapper.convertValue(data, Object.class));
    }

    private static DashboardWidget widget(User user, Integration integration, Source source) {
        return DashboardWidget.builder().userId(user.getId()).integration(integration).type(source.widget()).settings(Map.of()).build();
    }

    private boolean canExecute(User user, Integration integration) {
        try {
            securityService.verifyCanExecute(user, integration.getId());
            return true;
        } catch (AccessDeniedException e) {
            return false;
        }
    }
}
