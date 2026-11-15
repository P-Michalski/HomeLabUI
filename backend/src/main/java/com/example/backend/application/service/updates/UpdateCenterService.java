package com.example.backend.application.service.updates;

import com.example.backend.application.dto.updates.UpdateDtos.IntegrationUpdates;
import com.example.backend.application.dto.updates.UpdateDtos.Update;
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
                found.action() != null, found.detail());
    }

    /** Installs one update. The key must name an installable update the integration reports right now. */
    public void install(User user, UUID integrationId, String key) {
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
            String details = found.target() + ": " + Objects.toString(found.current(), "?") + " → " + Objects.toString(found.available(), "?");
            try {
                fetcher.adapterFor(widget).executeAction(widget, integration, found.action(), new HashMap<>(found.params()));
            } catch (RuntimeException e) {
                audit.recordFor(user, AuditAction.UPDATE_INSTALLED, false, integration.getName(), details + " | " + e.getMessage());
                throw e;
            }
            audit.recordFor(user, AuditAction.UPDATE_INSTALLED, true, integration.getName(), details);
            fetcher.forgetIntegration(integrationId);
            return;
        }
        throw new IllegalStateException("This update is not pending any more. Refresh the list.");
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
