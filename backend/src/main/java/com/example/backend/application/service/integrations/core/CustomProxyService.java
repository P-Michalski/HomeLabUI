package com.example.backend.application.service.integrations.core;

import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.databind.json.JsonMapper;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class CustomProxyService {

    /** The studio's test shows at most this much of an answer. */
    static final int TEST_LIMIT_BYTES = 512 * 1024;
    private static final Set<String> METHODS = Set.of("GET", "POST", "PUT", "PATCH", "DELETE");

    private final IntegrationHttpClientFactory httpClientFactory;
    private final JsonMapper jsonMapper;

    public void testConnection(Integration integration) {
        httpClientFactory.getRestClientBuilder(integration).build()
                .get()
                .uri("/")
                .retrieve()
                // An API may have nothing at its root, which still proves that the server answered.
                .onStatus(
                        status -> status.isSameCodeAs(HttpStatus.NOT_FOUND) || status.isSameCodeAs(HttpStatus.METHOD_NOT_ALLOWED),
                        (request, response) -> {
                        }
                )
                .toBodilessEntity();
    }

    public Object fetchWidgetData(Integration integration, String endpoint) {
        return fetchSource(integration, new CustomDataSource("main", endpoint, "GET", null));
    }

    /** One source's answer: GET, or POST with its JSON body. */
    public Object fetchSource(Integration integration, CustomDataSource source) {
        requireRelativeEndpoint(source.endpoint());
        RestClient client = httpClientFactory.getRestClientBuilder(integration).build();
        if (source.reads()) {
            return client.get().uri(source.endpoint()).retrieve().body(Object.class);
        }
        RestClient.RequestBodySpec request = client.post().uri(source.endpoint());
        if (source.body() != null) {
            request.contentType(MediaType.APPLICATION_JSON).body(source.body());
        }
        return request.retrieve().body(Object.class);
    }

    /**
     * Every source of a widget, for a widget that lists them: {@code {"$multi": 1, "sources": {...}, "errors": {...}}}.
     * A source that fails leaves its error and the others still show; when all fail, the first error is thrown.
     */
    public Map<String, Object> fetchSources(Integration integration, List<CustomDataSource> sources) {
        Map<String, Object> data = new LinkedHashMap<>();
        Map<String, String> errors = new LinkedHashMap<>();
        RuntimeException first = null;
        for (CustomDataSource source : sources) {
            try {
                data.put(source.id(), fetchSource(integration, source));
            } catch (RuntimeException e) {
                if (first == null) first = e;
                errors.put(source.id(), describe(e));
            }
        }
        if (data.isEmpty() && first != null) {
            throw first;
        }
        Map<String, Object> answer = new LinkedHashMap<>();
        answer.put("$multi", 1);
        answer.put("sources", data);
        answer.put("errors", errors);
        return answer;
    }

    public void executeWidgetAction(Integration integration, String endpoint, String httpMethod, Map<String, Object> payload) {
        requireRelativeEndpoint(endpoint);
        RestClient client = httpClientFactory.getRestClientBuilder(integration).build();

        RestClient.RequestBodySpec request = client.method(HttpMethod.valueOf(method(httpMethod)))
                .uri(endpoint);

        if (payload != null && !payload.isEmpty() && !"GET".equals(method(httpMethod))) {
            request.body(payload);
        }

        request.retrieve().toBodilessEntity();
    }

    /**
     * One request for Widget Studio's test, answered whatever happens: the status, the time, the answer and the error,
     * so the studio can show why a request fails instead of only that it failed.
     */
    public CustomRequestResult request(Integration integration, String httpMethod, String endpoint, Object body) {
        requireRelativeEndpoint(endpoint);
        String method = method(httpMethod);
        long start = System.nanoTime();
        try {
            RestClient client = httpClientFactory.getRestClientBuilder(integration).build();
            RestClient.RequestBodySpec request = client.method(HttpMethod.valueOf(method)).uri(endpoint);
            if (body != null && !"GET".equals(method)) {
                request.contentType(MediaType.APPLICATION_JSON).body(body);
            }
            return request.exchange((req, response) -> {
                int status = response.getStatusCode().value();
                MediaType type = response.getHeaders().getContentType();
                byte[] bytes;
                try (InputStream in = response.getBody()) {
                    bytes = in.readNBytes(TEST_LIMIT_BYTES + 1);
                }
                boolean truncated = bytes.length > TEST_LIMIT_BYTES;
                String text = new String(bytes, 0, Math.min(bytes.length, TEST_LIMIT_BYTES), StandardCharsets.UTF_8);
                Object data = parse(text, truncated);
                boolean ok = response.getStatusCode().is2xxSuccessful();
                String error = ok ? null : "HTTP " + status + reasonOf(response.getStatusText(), data);
                return new CustomRequestResult(ok, status, millisSince(start), data, error,
                        type == null ? null : type.toString(), truncated);
            });
        } catch (RuntimeException e) {
            return new CustomRequestResult(false, 0, millisSince(start), null, describe(e), null, false);
        }
    }

    /** JSON when the text is JSON, otherwise the text itself (an HTML error page, plain text...). */
    private Object parse(String text, boolean truncated) {
        String trimmed = text.trim();
        if (trimmed.isEmpty()) return null;
        if (!truncated && (trimmed.startsWith("{") || trimmed.startsWith("[") || trimmed.startsWith("\""))) {
            try {
                return jsonMapper.readValue(trimmed, Object.class);
            } catch (RuntimeException e) {
                return text;
            }
        }
        return text;
    }

    private static String reasonOf(String statusText, Object data) {
        String detail = null;
        if (data instanceof Map<?, ?> map) {
            for (String key : List.of("message", "error", "detail", "title")) {
                if (map.get(key) instanceof String value && !value.isBlank()) {
                    detail = value;
                    break;
                }
            }
        } else if (data instanceof String text && !text.isBlank() && text.length() < 200 && !text.trim().startsWith("<")) {
            detail = text.trim();
        }
        String reason = detail != null ? detail : statusText;
        return reason == null || reason.isBlank() ? "" : ": " + reason;
    }

    /** A short, readable reason for a failed request. */
    static String describe(RuntimeException e) {
        if (e instanceof RestClientResponseException response) {
            String text = response.getStatusText();
            return "HTTP " + response.getStatusCode().value() + (text == null || text.isBlank() ? "" : ": " + text);
        }
        Throwable root = e;
        while (root.getCause() != null && root.getCause() != root) root = root.getCause();
        String message = root.getMessage() == null ? root.getClass().getSimpleName() : root.getMessage();
        return message.length() > 300 ? message.substring(0, 300) + "…" : message;
    }

    private static long millisSince(long start) {
        return (System.nanoTime() - start) / 1_000_000;
    }

    private static String method(String httpMethod) {
        String method = httpMethod == null ? "POST" : httpMethod.trim().toUpperCase(Locale.ROOT);
        if (!METHODS.contains(method)) {
            throw new IllegalArgumentException("Unsupported method: " + httpMethod);
        }
        return method;
    }

    /** Requests carry the integration's credentials, so they must stay on the integration's own server. */
    private static void requireRelativeEndpoint(String endpoint) {
        if (endpoint == null || !endpoint.startsWith("/") || endpoint.startsWith("//") || endpoint.contains("\\")) {
            throw new IllegalStateException("The endpoint must be a path starting with a single slash.");
        }
    }
}
