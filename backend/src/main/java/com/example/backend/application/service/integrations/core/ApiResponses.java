package com.example.backend.application.service.integrations.core;

import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;

import java.util.List;
import java.util.Map;
import java.util.function.Supplier;

/** Small helpers for reading the loosely typed JSON returned by the services we integrate with. */
public final class ApiResponses {
    private ApiResponses() {
    }

    /** Turns the usual call failures into messages a widget can show. */
    public static <T> T guarded(String service, Supplier<T> call) {
        try {
            return call.get();
        } catch (HttpClientErrorException.Unauthorized e) {
            throw new IllegalStateException(service + " rejected the login details.");
        } catch (HttpClientErrorException.Forbidden e) {
            throw new IllegalStateException(service + " does not allow this account to read that data.");
        } catch (ResourceAccessException e) {
            throw new IllegalStateException("Cannot reach " + service + ".");
        }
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
