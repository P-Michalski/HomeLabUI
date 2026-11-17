package com.example.backend.application.service.integrations.core;

import org.springframework.core.ParameterizedTypeReference;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/** Small helpers for reading the loosely typed JSON returned by the services we integrate with. */
public final class ApiResponses {
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };

    private ApiResponses() {
    }

    /** Reads a JSON object, treating an empty response as an empty object. */
    public static Map<String, Object> getObject(String service, RestClient client, String path, Object... variables) {
        Map<String, Object> body = guarded(service, () -> client.get().uri(path, variables).retrieve().body(OBJECT));
        return body == null ? Map.of() : body;
    }

    /** Reads a JSON array, treating an empty response as an empty list. */
    public static List<Map<String, Object>> getList(String service, RestClient client, String path, Object... variables) {
        List<Map<String, Object>> body = guarded(service, () -> client.get().uri(path, variables).retrieve().body(LIST));
        return body == null ? List.of() : body;
    }

    /** For services with login sessions: errors stay as they are, so that an expired session can be retried. */
    public static Map<String, Object> getObjectUnguarded(RestClient client, String path, Object... variables) {
        Map<String, Object> body = client.get().uri(path, variables).retrieve().body(OBJECT);
        return body == null ? Map.of() : body;
    }

    /** For services with login sessions: errors stay as they are, so that an expired session can be retried. */
    public static List<Map<String, Object>> getListUnguarded(RestClient client, String path, Object... variables) {
        List<Map<String, Object>> body = client.get().uri(path, variables).retrieve().body(LIST);
        return body == null ? List.of() : body;
    }

    /** Parses an ISO date with an offset. Missing or unreadable dates give null. */
    public static Long epochSeconds(String date) {
        try {
            return date == null ? null : OffsetDateTime.parse(date).toEpochSecond();
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    /** Turns the usual call failures into messages a widget can show. */
    public static <T> T guarded(String service, Supplier<T> call) {
        try {
            return call.get();
        } catch (HttpClientErrorException.Unauthorized e) {
            throw new IntegrationCallException(service + " rejected the login details.", IntegrationCallException.Reason.AUTH);
        } catch (HttpClientErrorException.Forbidden e) {
            throw new IntegrationCallException(service + " does not allow this account to read that data.",
                    IntegrationCallException.Reason.FORBIDDEN);
        } catch (ResourceAccessException e) {
            String tls = tlsProblem(e);
            if (tls != null) {
                throw new IntegrationCallException("The TLS connection to " + service + " failed (" + tls + "). A self-signed server certificate needs "
                        + "Ignore TLS errors or its CA; a client certificate must be signed by the CA the service trusts.",
                        IntegrationCallException.Reason.UNREACHABLE);
            }
            throw new IntegrationCallException("Cannot reach " + service + ".", IntegrationCallException.Reason.UNREACHABLE);
        }
    }

    /** The reason of a failed TLS handshake somewhere in the causes, or null when the failure was something else. */
    static String tlsProblem(Throwable error) {
        for (Throwable cause = error; cause != null; cause = cause.getCause()) {
            if (cause instanceof javax.net.ssl.SSLException) {
                String message = String.valueOf(cause.getMessage());
                if (message.contains("PKIX") || message.contains("certificate_unknown")) return "the server certificate is not trusted";
                if (message.contains("bad_certificate") || message.contains("certificate_required") || message.contains("unknown_ca")) {
                    return "the service refused the client certificate";
                }
                if (message.contains("No subject alternative") || message.contains("doesn't match")) return "the server certificate is for another address";
                return message.length() > 120 ? message.substring(0, 120) + "…" : message;
            }
        }
        return null;
    }

    public static String text(Map<String, Object> map, String key) {
        Object value = map.get(key);
        return value == null ? null : value.toString();
    }

    public static long whole(Map<String, Object> map, String key) {
        return map.get(key) instanceof Number number ? number.longValue() : 0;
    }

    public static double decimal(Map<String, Object> map, String key) {
        return map.get(key) instanceof Number number ? number.doubleValue() : 0;
    }

    public static boolean flag(Map<String, Object> map, String key) {
        return Boolean.TRUE.equals(map.get(key));
    }

    @SuppressWarnings("unchecked")
    public static Map<String, Object> child(Map<String, Object> map, String key) {
        return map.get(key) instanceof Map<?, ?> value ? (Map<String, Object>) value : Map.of();
    }

    @SuppressWarnings("unchecked")
    public static List<Map<String, Object>> children(Map<String, Object> map, String key) {
        return map.get(key) instanceof List<?> value ? (List<Map<String, Object>>) value : List.of();
    }
}
