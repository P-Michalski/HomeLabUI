package com.example.backend.application.service.problems;

import com.example.backend.application.service.secrets.SecretService;
import com.example.backend.application.dto.problems.ProblemDtos.CheckedSource;
import com.example.backend.application.dto.problems.ProblemDtos.Report;
import com.example.backend.application.dto.problems.ProblemDtos.SyncRequest;
import com.example.backend.application.service.ProblemLogService;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.Duration;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Consumer;

/**
 * Checks every active integration in the background, also while no browser is open, and keeps each user's
 * problem log up to date: alerts and failures the integration reports, and the integration itself when it
 * cannot be reached.
 *
 * Integrations are checked once per round, in parallel, and each user then gets the part they may read.
 * The interval is homelab.problems.interval (one minute by default).
 */
@Slf4j
@Service
public class IntegrationWatcher {
    public static final String UNREACHABLE = "UNREACHABLE";
    public static final String PLUGIN_SOURCE = "PLUGIN";
    private static final int PARALLEL_CHECKS = 8;
    private static final Duration CHECK_TIMEOUT = Duration.ofSeconds(45);
    /** "Check now" from several open dashboards at once runs one check, not one each. */
    private static final Duration MIN_GAP_FOR_MANUAL_CHECK = Duration.ofSeconds(10);

    private final IntegrationRepository integrationRepository;
    private final UserRepository userRepository;
    private final IntegrationSecurityService securityService;
    private final ProblemLogService problemLog;
    private final List<IntegrationAdapter> adapters;
    private final JsonMapper jsonMapper;
    private final List<Consumer<IntegrationCheck>> listeners = new CopyOnWriteArrayList<>();
    private final List<Runnable> afterRound = new CopyOnWriteArrayList<>();
    private final TransactionTemplate readOnly;
    private final Clock clock;
    private final Object roundLock = new Object();
    private volatile Instant lastRound = Instant.EPOCH;

    @Value("${homelab.problems.enabled:true}")
    private boolean enabled = true;

    @Autowired
    public IntegrationWatcher(IntegrationRepository integrationRepository, UserRepository userRepository,
                              IntegrationSecurityService securityService, ProblemLogService problemLog,
                              List<IntegrationAdapter> adapters, JsonMapper jsonMapper, PlatformTransactionManager transactions) {
        this(integrationRepository, userRepository, securityService, problemLog, adapters, jsonMapper, readOnly(transactions), Clock.systemUTC());
    }

    IntegrationWatcher(IntegrationRepository integrationRepository, UserRepository userRepository,
                       IntegrationSecurityService securityService, ProblemLogService problemLog,
                       List<IntegrationAdapter> adapters, JsonMapper jsonMapper, TransactionTemplate readOnly, Clock clock) {
        this.integrationRepository = integrationRepository;
        this.userRepository = userRepository;
        this.securityService = securityService;
        this.problemLog = problemLog;
        this.adapters = adapters;
        this.jsonMapper = jsonMapper;
        this.readOnly = readOnly;
        this.clock = clock;
    }

    private static TransactionTemplate readOnly(PlatformTransactionManager transactions) {
        TransactionTemplate template = new TransactionTemplate(transactions);
        template.setReadOnly(true);
        return template;
    }

    /** The outcome of checking one integration in one round. */
    public record IntegrationCheck(Integration integration, Instant checkedAt, boolean reachable, long responseMillis,
                                   String reason, List<Report> reports, List<CheckedSource> checked) {
    }

    /** Lets other features (uptime history) use each round's results without checking the services again. */
    public void addListener(Consumer<IntegrationCheck> listener) {
        listeners.add(listener);
    }

    /** Runs after every round, once all problem logs are up to date (notifications). */
    public void addAfterRound(Runnable task) {
        afterRound.add(task);
    }

    @Scheduled(initialDelayString = "${homelab.problems.initial-delay:PT20S}", fixedDelayString = "${homelab.problems.interval:PT1M}")
    public void scheduledRound() {
        if (enabled) checkAll();
    }

    /** Checks now, unless a round has just finished; used by the refresh button. */
    public void checkSoon() {
        if (Duration.between(lastRound, clock.instant()).compareTo(MIN_GAP_FOR_MANUAL_CHECK) >= 0) {
            checkAll();
        } else {
            synchronized (roundLock) {
                // Waits for a round in progress, so the caller reads its results.
            }
        }
    }

    /** One round: checks every active integration, then updates the log of every user. */
    public void checkAll() {
        synchronized (roundLock) {
            List<Integration> integrations = integrationRepository.findAllByIsActiveTrue();
            Map<UUID, IntegrationCheck> results = checkInParallel(integrations);
            for (IntegrationCheck result : results.values()) {
                for (Consumer<IntegrationCheck> listener : listeners) {
                    try {
                        listener.accept(result);
                    } catch (RuntimeException e) {
                        log.warn("Problem watcher listener failed: {}", e.getMessage());
                    }
                }
            }
            for (User user : userRepository.findAll()) {
                if (!user.isEnabled()) continue;
                try {
                    problemLog.sync(user.getId(), requestFor(user, results));
                } catch (RuntimeException e) {
                    log.warn("Could not update the problem log of user {}: {}", user.getId(), e.getMessage());
                }
            }
            for (Runnable task : afterRound) {
                try {
                    task.run();
                } catch (RuntimeException e) {
                    log.warn("After-round task failed: {}", e.getMessage());
                }
            }
            lastRound = clock.instant();
        }
    }

    private SyncRequest requestFor(User user, Map<UUID, IntegrationCheck> results) {
        List<Report> reports = new ArrayList<>();
        List<CheckedSource> checked = new ArrayList<>();
        List<UUID> known = readOnly.execute(status -> securityService.getAllowedIntegrationsForUser(user).stream()
                .map(Integration::getId).toList());
        for (UUID integrationId : known) {
            IntegrationCheck result = results.get(integrationId);
            if (result == null) continue;
            reports.addAll(result.reports());
            checked.addAll(result.checked());
        }
        return new SyncRequest(reports, checked, known);
    }

    private Map<UUID, IntegrationCheck> checkInParallel(List<Integration> integrations) {
        Map<UUID, IntegrationCheck> results = new LinkedHashMap<>();
        if (integrations.isEmpty()) return results;
        ExecutorService pool = Executors.newFixedThreadPool(Math.min(PARALLEL_CHECKS, integrations.size()), runnable -> {
            Thread thread = new Thread(runnable, "integration-watcher");
            thread.setDaemon(true);
            return thread;
        });
        try {
            Map<Integration, Future<IntegrationCheck>> running = new LinkedHashMap<>();
            for (Integration integration : integrations) {
                adapterFor(integration).ifPresent(adapter -> running.put(integration, pool.submit(() -> check(integration, adapter))));
            }
            Instant deadline = clock.instant().plus(CHECK_TIMEOUT);
            for (Map.Entry<Integration, Future<IntegrationCheck>> entry : running.entrySet()) {
                Integration integration = entry.getKey();
                try {
                    long wait = Math.max(1, Duration.between(clock.instant(), deadline).toMillis());
                    results.put(integration.getId(), entry.getValue().get(wait, TimeUnit.MILLISECONDS));
                } catch (TimeoutException e) {
                    entry.getValue().cancel(true);
                    results.put(integration.getId(), unreachable(integration, clock.instant(), CHECK_TIMEOUT.toMillis(),
                            IntegrationCallException.Reason.UNREACHABLE.name(), "The service did not answer in time.", List.of(), List.of()));
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    break;
                } catch (ExecutionException e) {
                    log.warn("Checking integration {} failed: {}", integration.getId(), e.getCause().getMessage());
                }
            }
        } finally {
            pool.shutdownNow();
        }
        return results;
    }

    private Optional<IntegrationAdapter> adapterFor(Integration integration) {
        return adapters.stream().filter(adapter -> adapter.getSupportedType() == integration.getType()).findFirst();
    }

    /**
     * Reads the integration's problem sources; one that fails makes the integration unreachable. An integration
     * without problem sources is only tested for whether it answers.
     */
    IntegrationCheck check(Integration integration, IntegrationAdapter adapter) {
        Instant start = clock.instant();
        List<ProblemSources.Source> sources = ProblemSources.of(integration.getType());
        List<Report> reports = new ArrayList<>();
        List<CheckedSource> checked = new ArrayList<>();
        Failure failure = null;

        if (sources.isEmpty()) {
            try {
                adapter.testConnection(integration);
            } catch (RuntimeException e) {
                failure = Failure.of(e);
            }
        }
        for (ProblemSources.Source source : sources) {
            try {
                DashboardWidget probe = DashboardWidget.builder().integration(integration).type(source.widgetType()).settings(Map.of()).build();
                Object data = jsonMapper.convertValue(adapter.getWidgetData(probe, integration), Object.class);
                checked.add(new CheckedSource(integration.getId(), source.widgetType().name()));
                for (ProblemSources.Found found : source.read().apply(data)) {
                    String identity = found.key() != null ? "key:" + found.key() : ProblemSources.stableTitle(found.title());
                    reports.add(new Report(integration.getId() + "|" + source.widgetType().name() + "|" + identity,
                            integration.getId(), integration.getName(), source.widgetType().name(), found.severity(), found.title(), found.detail()));
                }
            } catch (RuntimeException e) {
                if (failure == null) failure = Failure.of(e);
            }
        }

        // Checks the integration defines itself (plugins, agents).
        try {
            String own = adapter.problemSource();
            adapter.problems(integration).ifPresent(found -> {
                for (ProblemSources.Found problem : found) {
                    String identity = problem.key() != null ? "key:" + problem.key() : ProblemSources.stableTitle(problem.title());
                    reports.add(new Report(integration.getId() + "|" + own + "|" + identity, integration.getId(), integration.getName(),
                            own, problem.severity(), problem.title(), problem.detail()));
                }
                checked.add(new CheckedSource(integration.getId(), own));
            });
        } catch (RuntimeException e) {
            if (failure == null) failure = Failure.of(e);
        }

        // The secret: expired, expiring soon or due for rotation. Known without asking the service.
        ZonedDateTime now = ZonedDateTime.ofInstant(clock.instant(), ZoneId.systemDefault());
        SecretService.problem(integration, now).ifPresent(problem -> reports.add(new Report(
                integration.getId() + "|" + SecretService.SOURCE + "|key:secret",
                integration.getId(), integration.getName(), SecretService.SOURCE,
                problem.severity(), problem.title(), problem.detail())));
        checked.add(new CheckedSource(integration.getId(), SecretService.SOURCE));

        long millis = Duration.between(start, clock.instant()).toMillis();
        if (failure != null) {
            return unreachable(integration, start, millis, failure.reason(), failure.message(), reports, checked);
        }
        checked.add(new CheckedSource(integration.getId(), UNREACHABLE));
        return new IntegrationCheck(integration, start, true, millis, null, reports, checked);
    }

    private IntegrationCheck unreachable(Integration integration, Instant at, long millis, String reason, String message,
                                         List<Report> reports, List<CheckedSource> checked) {
        List<Report> all = new ArrayList<>(reports);
        all.add(new Report(integration.getId() + "|" + UNREACHABLE, integration.getId(), integration.getName(), UNREACHABLE,
                "warning", reason, message));
        return new IntegrationCheck(integration, at, false, millis, reason, all, checked);
    }

    /** Why a check failed, in the same terms the dashboard uses for a failing widget. */
    record Failure(String reason, String message) {
        private static final java.util.regex.Pattern UNREACHABLE_TEXT =
                java.util.regex.Pattern.compile("(?i)cannot reach|could not reach|unreachable|timed? ?out|connection refused|no route");
        private static final java.util.regex.Pattern AUTH_TEXT =
                java.util.regex.Pattern.compile("(?i)\\b401\\b|unauthori[sz]ed|rejected the (key|token|password)|invalid (api )?(key|token)|wrong password");

        static Failure of(RuntimeException e) {
            // Adapters often wrap the HTTP error in their own message, so the cause decides when there is one.
            for (Throwable cause = e; cause != null; cause = cause.getCause() == cause ? null : cause.getCause()) {
                Failure known = known(cause);
                if (known != null) return known;
            }
            String message = e.getMessage() == null ? "The check failed." : e.getMessage();
            if (UNREACHABLE_TEXT.matcher(message).find()) return new Failure(IntegrationCallException.Reason.UNREACHABLE.name(), message);
            if (AUTH_TEXT.matcher(message).find()) return new Failure(IntegrationCallException.Reason.AUTH.name(), message);
            return new Failure("UNKNOWN", message);
        }

        private static Failure known(Throwable e) {
            if (e instanceof IntegrationCallException call) {
                return new Failure(call.getReason().name(), call.getMessage());
            }
            if (e instanceof RestClientResponseException response) {
                int code = response.getStatusCode().value();
                IntegrationCallException.Reason reason = switch (code) {
                    case 401 -> IntegrationCallException.Reason.AUTH;
                    case 403 -> IntegrationCallException.Reason.FORBIDDEN;
                    case 404 -> IntegrationCallException.Reason.NOT_FOUND;
                    default -> code >= 500 ? IntegrationCallException.Reason.SERVER_ERROR : IntegrationCallException.Reason.BAD_RESPONSE;
                };
                return new Failure(reason.name(), "The service answered with HTTP " + code + ".");
            }
            if (e instanceof ResourceAccessException || e instanceof java.net.ConnectException
                    || e instanceof java.net.http.HttpTimeoutException || e instanceof java.net.UnknownHostException) {
                return new Failure(IntegrationCallException.Reason.UNREACHABLE.name(), "Cannot reach the service.");
            }
            if (e instanceof RestClientException) {
                return new Failure(IntegrationCallException.Reason.BAD_RESPONSE.name(), "The service sent an answer that could not be read.");
            }
            return null;
        }
    }
}
