package com.example.backend.application.service.integrations.truenas;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/** One logged-in JSON-RPC session with a TrueNAS server. */
final class TrueNasConnection implements WebSocket.Listener, AutoCloseable {
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration CALL_TIMEOUT = Duration.ofSeconds(20);
    private static final Duration FIRST_SAMPLE_TIMEOUT = Duration.ofSeconds(6);
    private static final String REALTIME_EVENT = "reporting.realtime";

    /** The connection dropped, so the same call may succeed on a new one. */
    static final class ConnectionLostException extends RuntimeException {
        ConnectionLostException(String message) {
            super(message);
        }
    }

    private final JsonMapper jsonMapper;
    private final int configuration;
    private final AtomicLong nextId = new AtomicLong();
    private final Map<Long, CompletableFuture<Object>> pending = new ConcurrentHashMap<>();
    private final StringBuilder incoming = new StringBuilder();
    private final AtomicBoolean realtimeRequested = new AtomicBoolean();
    private final CompletableFuture<Void> firstRealtimeSample = new CompletableFuture<>();
    private final Object sendLock = new Object();

    private WebSocket socket;
    private volatile boolean closed;
    private volatile long lastUsedNanos = System.nanoTime();
    private volatile Map<String, Object> latestRealtimeSample = Map.of();

    private TrueNasConnection(JsonMapper jsonMapper, int configuration) {
        this.jsonMapper = jsonMapper;
        this.configuration = configuration;
    }

    static TrueNasConnection open(JsonMapper jsonMapper, HttpClient client, URI uri, String apiKey, int configuration) {
        TrueNasConnection connection = new TrueNasConnection(jsonMapper, configuration);
        try {
            connection.socket = client.newWebSocketBuilder()
                    .connectTimeout(CONNECT_TIMEOUT)
                    .buildAsync(uri, connection)
                    .get(CONNECT_TIMEOUT.toSeconds() + 1, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Cannot reach TrueNAS.");
        } catch (ExecutionException | TimeoutException e) {
            throw new IllegalStateException("Cannot reach TrueNAS. Check the address and that it uses https://.");
        }

        if (!Boolean.TRUE.equals(connection.callUnchecked("auth.login_with_api_key", List.of(apiKey)))) {
            connection.close();
            throw new IllegalStateException("TrueNAS rejected the API key.");
        }
        return connection;
    }

    boolean isUsable(int expectedConfiguration) {
        return !closed && configuration == expectedConfiguration;
    }

    boolean isIdleLongerThan(Duration idle) {
        return System.nanoTime() - lastUsedNanos > idle.toNanos();
    }

    Object call(String method, List<?> params) {
        lastUsedNanos = System.nanoTime();
        return callUnchecked(method, params);
    }

    /** The server streams samples every few seconds once asked, so reads are answered from the latest one. */
    Map<String, Object> latestRealtimeSample() {
        lastUsedNanos = System.nanoTime();
        if (realtimeRequested.compareAndSet(false, true)) {
            callUnchecked("core.subscribe", List.of(REALTIME_EVENT));
        }

        try {
            firstRealtimeSample.get(FIRST_SAMPLE_TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Cannot read live data from TrueNAS.");
        } catch (ExecutionException | TimeoutException e) {
            throw new IllegalStateException("TrueNAS did not send live data in time.");
        }
        return latestRealtimeSample;
    }

    private Object callUnchecked(String method, List<?> params) {
        if (closed) {
            throw new ConnectionLostException("The TrueNAS connection is closed.");
        }

        long id = nextId.incrementAndGet();
        CompletableFuture<Object> result = new CompletableFuture<>();
        pending.put(id, result);
        try {
            send(jsonMapper.writeValueAsString(Map.of("jsonrpc", "2.0", "id", id, "method", method, "params", params)));
            return result.get(CALL_TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("The TrueNAS request was interrupted.");
        } catch (TimeoutException e) {
            throw new IllegalStateException("TrueNAS did not answer in time.");
        } catch (ExecutionException e) {
            if (e.getCause() instanceof RuntimeException cause) {
                throw cause;
            }
            throw new IllegalStateException("The TrueNAS request failed.");
        } finally {
            pending.remove(id);
        }
    }

    private void send(String message) throws InterruptedException, ExecutionException, TimeoutException {
        // A WebSocket refuses a new message while the previous one is still being written.
        synchronized (sendLock) {
            socket.sendText(message, true).get(CALL_TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        }
    }

    @Override
    public void onOpen(WebSocket webSocket) {
        webSocket.request(1);
    }

    @Override
    public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
        incoming.append(data);
        if (last) {
            String message = incoming.toString();
            incoming.setLength(0);
            handleMessage(message);
        }
        webSocket.request(1);
        return null;
    }

    @Override
    public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
        markClosed();
        return null;
    }

    @Override
    public void onError(WebSocket webSocket, Throwable error) {
        markClosed();
    }

    @SuppressWarnings("unchecked")
    private void handleMessage(String text) {
        Map<String, Object> message;
        try {
            message = jsonMapper.readValue(text, Map.class);
        } catch (JacksonException e) {
            return;
        }

        if (message.get("id") instanceof Number id) {
            CompletableFuture<Object> result = pending.get(id.longValue());
            if (result != null) {
                if (message.get("error") instanceof Map<?, ?> error) {
                    result.completeExceptionally(new IllegalStateException(describeError((Map<String, Object>) error)));
                } else {
                    result.complete(message.get("result"));
                }
            }
        } else if ("collection_update".equals(message.get("method"))
                && message.get("params") instanceof Map<?, ?> params
                && REALTIME_EVENT.equals(params.get("collection"))
                && params.get("fields") instanceof Map<?, ?> fields) {
            latestRealtimeSample = (Map<String, Object>) fields;
            firstRealtimeSample.complete(null);
        }
    }

    static String describeError(Map<String, Object> error) {
        if (error.get("data") instanceof Map<?, ?> data && data.get("reason") instanceof String reason && !reason.isBlank()) {
            return reason.trim();
        }
        return error.get("message") instanceof String message ? message : "TrueNAS returned an error.";
    }

    private void markClosed() {
        closed = true;
        ConnectionLostException lost = new ConnectionLostException("The TrueNAS connection was lost.");
        pending.values().forEach(result -> result.completeExceptionally(lost));
        firstRealtimeSample.completeExceptionally(lost);
    }

    @Override
    public void close() {
        markClosed();
        if (socket != null) {
            socket.sendClose(WebSocket.NORMAL_CLOSURE, "").exceptionally(error -> null);
        }
    }
}
