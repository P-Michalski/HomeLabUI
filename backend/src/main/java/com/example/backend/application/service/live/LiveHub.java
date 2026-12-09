package com.example.backend.application.service.live;

import com.example.backend.application.dto.problems.ProblemDtos.ProblemResponse;
import com.example.backend.application.service.ProblemLogService;
import com.example.backend.application.service.RefreshTokenService;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.integrations.core.CustomDataSource;
import com.example.backend.application.service.problems.IntegrationWatcher;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.DashboardWidgetRepository;
import com.example.backend.domain.integrations.widget.WidgetType;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.exception.ApiErrorResponse;
import com.example.backend.infrastructure.exception.GlobalExceptionHandler;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import jakarta.annotation.PreDestroy;
import lombok.extern.slf4j.Slf4j;
import org.hibernate.Hibernate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Pushes changes to open browser tabs over Server-Sent Events, so they no longer ask every 30 seconds.
 * <p>
 * Each tab opens one stream and tells which widgets it shows. The hub refreshes every source those widgets need,
 * once per refresh interval however many tabs and users watch it, and sends a widget's data only when it changed.
 * It also sends the open problems after each background check when they changed, and closes the stream of a session
 * that was signed out.
 */
@Slf4j
@Service
public class LiveHub {
    private static final long STREAM_LIFETIME_MS = Duration.ofMinutes(10).toMillis();
    private static final int MAX_STREAMS_PER_USER = 10;
    private static final int MAX_WIDGETS_PER_STREAM = 300;

    /** One open tab. */
    static final class Stream {
        final UUID id = UUID.randomUUID();
        final UUID userId;
        final UUID sessionId;
        final SseEmitter emitter;
        final Instant openedAt;
        /** Widget ID to the source it reads. */
        final Map<UUID, WidgetDataFetcher.SourceKey> widgets = new ConcurrentHashMap<>();
        /** What was last sent for each widget, so unchanged data is not sent again. */
        final Map<UUID, Integer> sentHashes = new ConcurrentHashMap<>();
        volatile boolean closed;

        Stream(UUID userId, UUID sessionId, SseEmitter emitter, Instant openedAt) {
            this.userId = userId;
            this.sessionId = sessionId;
            this.emitter = emitter;
            this.openedAt = openedAt;
        }
    }

    private final WidgetDataFetcher fetcher;
    private final DashboardWidgetRepository widgets;
    private final IntegrationSecurityService security;
    private final ProblemLogService problemLog;
    private final RefreshTokenService sessions;
    private final GlobalExceptionHandler errors;
    private final TransactionTemplate readOnly;
    private final Clock clock = Clock.systemUTC();
    private final Duration refreshInterval;
    private final Map<UUID, Stream> streams = new ConcurrentHashMap<>();
    private final Map<UUID, Integer> problemHashes = new ConcurrentHashMap<>();
    private final Set<WidgetDataFetcher.SourceKey> refreshing = ConcurrentHashMap.newKeySet();
    private final ExecutorService pool = Executors.newFixedThreadPool(8, runnable -> {
        Thread thread = new Thread(runnable, "live-refresh-" + THREADS.incrementAndGet());
        thread.setDaemon(true);
        return thread;
    });
    private static final AtomicInteger THREADS = new AtomicInteger();
    private final AtomicLong eventsSent = new AtomicLong();
    private final AtomicLong eventsSkipped = new AtomicLong();

    public LiveHub(WidgetDataFetcher fetcher, DashboardWidgetRepository widgets, IntegrationSecurityService security,
                   ProblemLogService problemLog, RefreshTokenService sessions, GlobalExceptionHandler errors,
                   PlatformTransactionManager transactions, IntegrationWatcher watcher,
                   @Value("${homelab.live.refresh-interval:PT30S}") Duration refreshInterval) {
        this.fetcher = fetcher;
        this.widgets = widgets;
        this.security = security;
        this.problemLog = problemLog;
        this.sessions = sessions;
        this.errors = errors;
        this.readOnly = new TransactionTemplate(transactions);
        this.readOnly.setReadOnly(true);
        this.refreshInterval = refreshInterval;
        watcher.addAfterRound(this::sendChangedProblems);
    }

    /** Opens a stream for a signed-in tab. The stream ends after ten minutes, and the tab opens a new one. */
    public SseEmitter open(User user, UUID sessionId) {
        SseEmitter emitter = new SseEmitter(STREAM_LIFETIME_MS);
        Stream stream = new Stream(user.getId(), sessionId, emitter, clock.instant());
        emitter.onCompletion(() -> close(stream));
        emitter.onTimeout(() -> close(stream));
        emitter.onError(error -> close(stream));
        dropOldestStreams(user.getId());
        streams.put(stream.id, stream);
        send(stream, "hello", Map.of("streamId", stream.id, "refreshSeconds", refreshInterval.toSeconds()));
        return emitter;
    }

    private void dropOldestStreams(UUID userId) {
        List<Stream> mine = streams.values().stream().filter(stream -> stream.userId.equals(userId))
                .sorted((a, b) -> a.openedAt.compareTo(b.openedAt)).toList();
        for (int i = 0; i <= mine.size() - MAX_STREAMS_PER_USER; i++) {
            mine.get(i).emitter.complete();
            close(mine.get(i));
        }
    }

    private void close(Stream stream) {
        stream.closed = true;
        streams.remove(stream.id);
    }

    /**
     * Sets which widgets a tab shows. Widgets of other users or of integrations the user may not read are left out.
     * Data already in memory is sent at once; the rest follows with the next refresh.
     */
    public Set<UUID> watch(User user, UUID streamId, Collection<UUID> widgetIds) {
        Stream stream = streams.get(streamId);
        if (stream == null || !stream.userId.equals(user.getId())) {
            throw new IllegalStateException("This live stream has ended. Open a new one.");
        }
        Map<UUID, WidgetDataFetcher.SourceKey> accepted = new LinkedHashMap<>();
        List<UUID> wanted = widgetIds.stream().distinct().limit(MAX_WIDGETS_PER_STREAM).toList();
        for (DashboardWidget widget : widgets.findAllById(wanted)) {
            if (!widget.getUserId().equals(user.getId())) continue;
            try {
                security.verifyCanRead(user, widget.getIntegration().getId());
                // Widgets whose sources send POST requests need the right to run actions (see WidgetDataController).
                if (widget.getType() == WidgetType.CUSTOM && CustomDataSource.anyWrites(widget.getSettings())) {
                    security.verifyCanExecute(user, widget.getIntegration().getId());
                }
            } catch (RuntimeException e) {
                continue;
            }
            accepted.put(widget.getId(), WidgetDataFetcher.SourceKey.of(widget));
        }
        stream.widgets.keySet().retainAll(accepted.keySet());
        stream.sentHashes.keySet().retainAll(accepted.keySet());
        stream.widgets.putAll(accepted);
        return accepted.keySet();
    }

    /** Every two seconds: refresh the sources that open tabs need and that are older than the refresh interval. */
    @Scheduled(fixedDelayString = "${homelab.live.tick:PT2S}")
    public void refreshDueSources() {
        Map<WidgetDataFetcher.SourceKey, UUID> needed = new HashMap<>();
        for (Stream stream : streams.values()) {
            stream.widgets.forEach((widgetId, key) -> needed.putIfAbsent(key, widgetId));
        }
        Instant due = clock.instant().minus(refreshInterval);
        needed.forEach((key, widgetId) -> {
            Optional<Instant> fetched = fetcher.fetchedAt(key);
            if ((fetched.isEmpty() || fetched.get().isBefore(due)) && refreshing.add(key)) {
                pool.submit(() -> {
                    try {
                        refresh(key, widgetId);
                    } finally {
                        refreshing.remove(key);
                    }
                });
            }
        });
    }

    /** Asks the service again for one source and sends the answer to every tab that shows it. */
    void refresh(WidgetDataFetcher.SourceKey key, UUID anyWidgetId) {
        DashboardWidget widget = readOnly.execute(status -> widgets.findById(anyWidgetId).map(found -> {
            Hibernate.initialize(found.getIntegration());
            return found;
        }).orElse(null));
        if (widget == null) {
            return;
        }
        WidgetDataFetcher.Result result;
        try {
            result = fetcher.result(widget, Duration.ZERO);
        } catch (RuntimeException e) {
            log.debug("Live refresh of {} failed: {}", key, e.getMessage());
            return;
        }
        deliver(key, result);
    }

    /**
     * After a widget action changed something in a service, its sources are fetched again on the next tick
     * instead of waiting for the refresh interval.
     */
    public void afterAction(UUID integrationId) {
        fetcher.forgetIntegration(integrationId);
    }

    private void deliver(WidgetDataFetcher.SourceKey key, WidgetDataFetcher.Result result) {
        Object payloadData = result.error() == null ? result.data() : null;
        ApiErrorResponse payloadError = result.error() == null ? null : describe(result.error());
        for (Stream stream : streams.values()) {
            stream.widgets.forEach((widgetId, watched) -> {
                if (!watched.equals(key)) return;
                Integer previous = stream.sentHashes.put(widgetId, result.hash());
                if (previous != null && previous == result.hash()) {
                    eventsSkipped.incrementAndGet();
                    return;
                }
                Map<String, Object> payload = new HashMap<>();
                payload.put("widgetId", widgetId);
                if (payloadError != null) payload.put("error", payloadError);
                else payload.put("data", payloadData);
                send(stream, "widget", payload);
            });
        }
    }

    /** The same error body as a failed GET of the widget's data, so the widget explains it the same way. */
    ApiErrorResponse describe(RuntimeException error) {
        if (error instanceof IntegrationCallException call) return errors.handleIntegrationCall(call);
        if (error instanceof RestClientResponseException response) return errors.handleServiceError(response);
        if (error instanceof ResourceAccessException unreachable) return errors.handleUnreachable(unreachable);
        if (error instanceof RestClientException unreadable) return errors.handleUnreadable(unreadable);
        if (error instanceof IllegalStateException || error instanceof IllegalArgumentException) {
            return ApiErrorResponse.builder().status(HttpStatus.BAD_REQUEST.value()).error("Bad Request").message(error.getMessage()).build();
        }
        return ApiErrorResponse.builder().status(HttpStatus.INTERNAL_SERVER_ERROR.value()).error("Internal Server Error")
                .message("The widget could not be loaded.").build();
    }

    /** After each background check, sends every connected user their open problems if they changed. */
    void sendChangedProblems() {
        Set<UUID> users = new HashSet<>();
        streams.values().forEach(stream -> users.add(stream.userId));
        users.forEach(userId -> sendProblems(userId, false));
    }

    /** Sends a user's open problems to their tabs, for example after one tab acknowledged a problem. */
    public void problemsChanged(UUID userId) {
        sendProblems(userId, true);
    }

    private void sendProblems(UUID userId, boolean always) {
        List<ProblemResponse> open;
        try {
            open = problemLog.open(userId);
        } catch (RuntimeException e) {
            log.debug("Could not read the open problems of {}: {}", userId, e.getMessage());
            return;
        }
        int hash = open.hashCode();
        Integer previous = problemHashes.put(userId, hash);
        if (!always && previous != null && previous == hash) {
            return;
        }
        streams.values().stream().filter(stream -> stream.userId.equals(userId)).forEach(stream -> send(stream, "problems", open));
    }

    /**
     * Every 15 seconds: a comment line keeps proxies from closing quiet streams, and streams of sessions that were
     * signed out elsewhere are told so and closed.
     */
    @Scheduled(fixedDelayString = "${homelab.live.heartbeat:PT15S}")
    public void heartbeat() {
        fetcher.forgetUnused();
        for (Stream stream : new ArrayList<>(streams.values())) {
            if (stream.sessionId != null && !sessions.isActive(stream.sessionId)) {
                endSession(stream);
            } else {
                sendComment(stream);
            }
        }
    }

    /** Closes at once the streams of a user's sessions that no longer exist. */
    public void closeEndedSessions(UUID userId) {
        for (Stream stream : new ArrayList<>(streams.values())) {
            if (stream.userId.equals(userId) && stream.sessionId != null && !sessions.isActive(stream.sessionId)) {
                endSession(stream);
            }
        }
    }

    private void endSession(Stream stream) {
        send(stream, "session-ended", Map.of());
        stream.emitter.complete();
        close(stream);
    }

    private void send(Stream stream, String event, Object data) {
        if (stream.closed) return;
        synchronized (stream) {
            try {
                stream.emitter.send(SseEmitter.event().name(event).data(data));
                eventsSent.incrementAndGet();
            } catch (IOException | IllegalStateException e) {
                close(stream);
            }
        }
    }

    private void sendComment(Stream stream) {
        if (stream.closed) return;
        synchronized (stream) {
            try {
                stream.emitter.send(SseEmitter.event().comment("ping"));
            } catch (IOException | IllegalStateException e) {
                close(stream);
            }
        }
    }

    /** Numbers for the performance measurements. */
    public Map<String, Object> counters() {
        Map<String, Object> counters = new LinkedHashMap<>(fetcher.counters());
        counters.put("openStreams", streams.size());
        counters.put("watchedWidgets", streams.values().stream().mapToInt(stream -> stream.widgets.size()).sum());
        counters.put("eventsSent", eventsSent.get());
        counters.put("unchangedNotSent", eventsSkipped.get());
        return counters;
    }

    int openStreams() {
        return streams.size();
    }

    @PreDestroy
    void shutdown() {
        pool.shutdownNow();
        streams.values().forEach(stream -> {
            try {
                stream.emitter.complete();
            } catch (RuntimeException ignored) {
                // The connection is going away anyway.
            }
        });
        streams.clear();
    }

    @Override
    public String toString() {
        return "LiveHub" + Objects.toString(counters());
    }
}
