package com.example.backend.application.service.integrations.dockge;

import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A Socket.IO connection to Dockge, which has no REST API. Socket.IO runs over Engine.IO: the server opens with
 * "0{...}", the client joins the default namespace with "40", calls are "42&lt;id&gt;[event, args...]" answered by
 * "43&lt;id&gt;[result]", events from the server are "42[event, args...]", and the server's ping "2" is answered
 * with "3". After signing in, Dockge sends its version ("info") and the stacks ("agent", "stackList") by itself.
 */
final class DockgeConnection implements WebSocket.Listener, AutoCloseable {
    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    static final Duration CALL_TIMEOUT = Duration.ofSeconds(30);
    private static final Pattern ACK = Pattern.compile("^43(\\d+)(.*)$", Pattern.DOTALL);
    private static final Pattern EVENT = Pattern.compile("^42(\\[.*)$", Pattern.DOTALL);

    private final JsonMapper jsonMapper;
    private final StringBuilder incoming = new StringBuilder();
    private final AtomicLong nextId = new AtomicLong();
    private final Map<Long, CompletableFuture<List<Object>>> pending = new ConcurrentHashMap<>();
    private final CompletableFuture<Void> joined = new CompletableFuture<>();
    private final CompletableFuture<Map<String, Object>> info = new CompletableFuture<>();
    private final CompletableFuture<Map<String, Object>> stackList = new CompletableFuture<>();
    private final Object sendLock = new Object();
    private WebSocket socket;

    private DockgeConnection(JsonMapper jsonMapper) {
        this.jsonMapper = jsonMapper;
    }

    /** Connects and signs in; throws with a reason the dashboard can show when either fails. */
    static DockgeConnection open(JsonMapper jsonMapper, HttpClient client, URI uri, String username, String password) {
        DockgeConnection connection = new DockgeConnection(jsonMapper);
        try {
            connection.socket = client.newWebSocketBuilder().connectTimeout(CONNECT_TIMEOUT).buildAsync(uri, connection)
                    .get(CONNECT_TIMEOUT.toSeconds() + 1, TimeUnit.SECONDS);
            connection.joined.get(CONNECT_TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Cannot reach Dockge.");
        } catch (ExecutionException | TimeoutException e) {
            connection.close();
            throw new IllegalStateException("Cannot reach Dockge. Check the address of its web interface.");
        }
        List<Object> answer = connection.call("login", Map.of("username", username, "password", password, "token", ""));
        if (!ok(answer)) {
            connection.close();
            throw new SecurityException("Dockge rejected the username or password.");
        }
        return connection;
    }

    /** Whether Dockge answered a call with {ok: true}. */
    static boolean ok(List<Object> answer) {
        return !answer.isEmpty() && answer.get(0) instanceof Map<?, ?> result && Boolean.TRUE.equals(result.get("ok"));
    }

    /** Calls a server event and waits for its answer. */
    List<Object> call(Object... args) {
        long id = nextId.incrementAndGet();
        CompletableFuture<List<Object>> result = new CompletableFuture<>();
        pending.put(id, result);
        try {
            send("42" + id + jsonMapper.writeValueAsString(args));
            return result.get(CALL_TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("The Dockge request was interrupted.");
        } catch (TimeoutException e) {
            throw new IllegalStateException("Dockge did not answer in time.");
        } catch (ExecutionException e) {
            throw new IllegalStateException("The Dockge connection was lost.");
        } finally {
            pending.remove(id);
        }
    }

    /** Dockge's version, sent after signing in. */
    Map<String, Object> info() {
        return await(info, "Dockge did not send its version.");
    }

    /** The stacks of this Dockge (not of remote agents), sent after signing in. */
    Map<String, Object> stacks() {
        return await(stackList, "Dockge did not send its stacks.");
    }

    private Map<String, Object> await(CompletableFuture<Map<String, Object>> future, String message) {
        try {
            return future.get(CALL_TIMEOUT.toSeconds(), TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException(message);
        } catch (ExecutionException | TimeoutException e) {
            throw new IllegalStateException(message);
        }
    }

    private void send(String message) throws InterruptedException, ExecutionException, TimeoutException {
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
            handle(webSocket, message);
        }
        webSocket.request(1);
        return null;
    }

    @Override
    public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
        lost();
        return null;
    }

    @Override
    public void onError(WebSocket webSocket, Throwable error) {
        lost();
    }

    @SuppressWarnings("unchecked")
    private void handle(WebSocket webSocket, String message) {
        if (message.equals("2")) {
            webSocket.sendText("3", true);
        } else if (message.startsWith("40")) {
            joined.complete(null);
        } else if (message.startsWith("0")) {
            webSocket.sendText("40", true);
        } else {
            Matcher ack = ACK.matcher(message);
            if (ack.matches()) {
                CompletableFuture<List<Object>> result = pending.get(Long.parseLong(ack.group(1)));
                if (result != null) result.complete(parse(ack.group(2)));
                return;
            }
            Matcher event = EVENT.matcher(message);
            if (!event.matches()) return;
            List<Object> args = parse(event.group(1));
            if (args.isEmpty()) return;
            if ("info".equals(args.get(0)) && args.size() > 1 && args.get(1) instanceof Map<?, ?> map && map.get("version") != null) {
                info.complete((Map<String, Object>) map);
            } else if ("agent".equals(args.get(0)) && args.size() > 2 && "stackList".equals(args.get(1))
                    && args.get(2) instanceof Map<?, ?> map && "".equals(String.valueOf(map.get("endpoint") == null ? "" : map.get("endpoint")))) {
                stackList.complete((Map<String, Object>) map);
            }
        }
    }

    @SuppressWarnings("unchecked")
    private List<Object> parse(String json) {
        try {
            Object value = jsonMapper.readValue(json, Object.class);
            return value instanceof List<?> list ? (List<Object>) list : List.of();
        } catch (JacksonException e) {
            return List.of();
        }
    }

    private void lost() {
        IllegalStateException lost = new IllegalStateException("The Dockge connection was lost.");
        new ArrayList<>(pending.values()).forEach(result -> result.completeExceptionally(lost));
        joined.completeExceptionally(lost);
        info.completeExceptionally(lost);
        stackList.completeExceptionally(lost);
    }

    @Override
    public void close() {
        lost();
        if (socket != null) socket.sendClose(WebSocket.NORMAL_CLOSURE, "").exceptionally(error -> null);
    }
}
