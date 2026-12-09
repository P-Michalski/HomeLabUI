package com.example.backend.application.service.live;

import com.example.backend.application.service.integrations.core.CustomDataSource;
import com.example.backend.application.service.integrations.core.CustomProxyService;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.WidgetType;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Reads widget data from the integrated services, shared between everyone who looks at the same thing.
 * <p>
 * Widgets with the same integration, type and settings show the same data, whoever owns them, so they share one
 * cache entry (a "source"). A fresh entry is answered from memory, and when several requests for a stale entry arrive
 * together, only one of them calls the service and the others wait for its answer. Permissions are checked by the
 * callers before they ask.
 */
@Service
public class WidgetDataFetcher {
    /** Sources nobody asked for in this long are forgotten. */
    private static final Duration FORGET_AFTER = Duration.ofMinutes(10);

    /** The answer of one source: data, or the error the service gave. */
    public record Result(Object data, RuntimeException error, Instant fetchedAt, int hash) {
        boolean freshFor(Duration maxAge, Instant now) {
            return fetchedAt.plus(maxAge).isAfter(now);
        }
    }

    /** What makes two widgets show the same data. */
    public record SourceKey(UUID integrationId, WidgetType type, String settings) {
        public static SourceKey of(DashboardWidget widget) {
            return new SourceKey(widget.getIntegration().getId(), widget.getType(),
                    widget.getSettings() == null ? "" : String.valueOf(new TreeMap<>(widget.getSettings())));
        }
    }

    private record Entry(Result result, Instant lastAsked) {
    }

    private final List<IntegrationAdapter> adapters;
    private final CustomProxyService customProxy;
    private final Clock clock;
    private final Map<SourceKey, Entry> cache = new ConcurrentHashMap<>();
    private final Map<SourceKey, CompletableFuture<Result>> inFlight = new ConcurrentHashMap<>();
    private final AtomicLong serviceCalls = new AtomicLong();
    private final AtomicLong cacheHits = new AtomicLong();

    @Autowired
    public WidgetDataFetcher(List<IntegrationAdapter> adapters, CustomProxyService customProxy) {
        this(adapters, customProxy, Clock.systemUTC());
    }

    WidgetDataFetcher(List<IntegrationAdapter> adapters, CustomProxyService customProxy, Clock clock) {
        this.adapters = adapters;
        this.customProxy = customProxy;
        this.clock = clock;
    }

    /** The widget's data, from the cache when it is younger than maxAge. Errors of the service are thrown. */
    public Object data(DashboardWidget widget, Duration maxAge) {
        Result result = result(widget, maxAge);
        if (result.error() != null) {
            throw result.error();
        }
        return result.data();
    }

    /** Like {@link #data}, but returns an error as part of the result instead of throwing it. */
    public Result result(DashboardWidget widget, Duration maxAge) {
        SourceKey key = SourceKey.of(widget);
        Instant now = clock.instant();
        Entry entry = cache.get(key);
        if (entry != null && entry.result().freshFor(maxAge, now)) {
            cache.put(key, new Entry(entry.result(), now));
            cacheHits.incrementAndGet();
            return entry.result();
        }
        // One call per source at a time: whoever comes first fetches, the rest wait for the same answer.
        CompletableFuture<Result> mine = new CompletableFuture<>();
        CompletableFuture<Result> running = inFlight.putIfAbsent(key, mine);
        if (running != null) {
            return join(running);
        }
        try {
            Result fresh = fetch(widget);
            cache.put(key, new Entry(fresh, clock.instant()));
            mine.complete(fresh);
            return fresh;
        } catch (RuntimeException e) {
            mine.completeExceptionally(e);
            throw e;
        } finally {
            inFlight.remove(key, mine);
        }
    }

    private static Result join(CompletableFuture<Result> future) {
        try {
            return future.join();
        } catch (CompletionException e) {
            throw e.getCause() instanceof RuntimeException runtime ? runtime : e;
        }
    }

    private Result fetch(DashboardWidget widget) {
        serviceCalls.incrementAndGet();
        Instant at = clock.instant();
        try {
            Object data = fetchFromService(widget);
            return new Result(data, null, at, Objects.hashCode(data));
        } catch (RuntimeException e) {
            // Errors are cached like data, so a service that is down is not asked again by every widget at once.
            return new Result(null, e, at, Objects.hash(e.getClass(), e.getMessage()));
        }
    }

    private Object fetchFromService(DashboardWidget widget) {
        if (widget.getType() == WidgetType.CUSTOM) {
            Map<String, Object> settings = widget.getSettings();
            List<CustomDataSource> sources = CustomDataSource.of(settings);
            if (sources.isEmpty()) {
                throw new IllegalArgumentException("Universal widget is missing dataSource configuration in settings.");
            }
            // A widget that lists its sources gets every answer at once; an older one its single answer as it was.
            if (CustomDataSource.listed(settings)) {
                return customProxy.fetchSources(widget.getIntegration(), sources);
            }
            return customProxy.fetchSource(widget.getIntegration(), sources.get(0));
        }
        return adapterFor(widget).getWidgetData(widget, widget.getIntegration());
    }

    public IntegrationAdapter adapterFor(DashboardWidget widget) {
        return adapters.stream()
                .filter(adapter -> adapter.getSupportedType() == widget.getIntegration().getType())
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("No adapter found for integration type: " + widget.getIntegration().getType()));
    }

    /** When the source was last fetched, if it is in memory. */
    public java.util.Optional<Instant> fetchedAt(SourceKey key) {
        Entry entry = cache.get(key);
        return entry == null ? java.util.Optional.empty() : java.util.Optional.of(entry.result().fetchedAt());
    }

    /** After an action changed something in a service, its widgets must not be answered from the cache. */
    public void forgetIntegration(UUID integrationId) {
        cache.keySet().removeIf(key -> key.integrationId().equals(integrationId));
    }

    /** Drops sources that nobody has asked for in a while. */
    public void forgetUnused() {
        Instant limit = clock.instant().minus(FORGET_AFTER);
        cache.entrySet().removeIf(entry -> entry.getValue().lastAsked().isBefore(limit));
    }

    /** Calls to the services and answers from memory since the start, for the performance measurements. */
    public Map<String, Long> counters() {
        return Map.of("serviceCalls", serviceCalls.get(), "cacheHits", cacheHits.get(), "cachedSources", (long) cache.size());
    }
}
