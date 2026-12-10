package com.example.backend.application.service.integrations.core;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * One request a Widget Studio widget reads its data from, as its settings describe it: {@code dataSources} (several,
 * each GET or POST with a JSON body), or {@code dataSource.endpoint} alone for widgets made before there were several.
 */
public record CustomDataSource(String id, String endpoint, String method, Object body) {
    /** At most this many requests per widget and refresh. */
    public static final int MAX_SOURCES = 6;

    public boolean reads() {
        return "GET".equals(method);
    }

    /** Whether the widget lists its sources (and so gets one answer per source), rather than the old single endpoint. */
    public static boolean listed(Map<String, Object> settings) {
        return settings != null && settings.get("dataSources") instanceof List<?> list && !list.isEmpty();
    }

    /** The widget's sources; the old single endpoint when it lists none. */
    public static List<CustomDataSource> of(Map<String, Object> settings) {
        List<CustomDataSource> sources = new ArrayList<>();
        if (listed(settings)) {
            for (Object entry : (List<?>) settings.get("dataSources")) {
                if (!(entry instanceof Map<?, ?> map) || sources.size() >= MAX_SOURCES) continue;
                Object id = map.get("id");
                Object endpoint = map.get("endpoint");
                if (id == null || String.valueOf(id).isBlank()) continue;
                sources.add(new CustomDataSource(String.valueOf(id),
                        endpoint == null || String.valueOf(endpoint).isBlank() ? "/" : String.valueOf(endpoint),
                        method(map.get("method")), map.get("body")));
            }
            return sources;
        }
        if (settings != null && settings.get("dataSource") instanceof Map<?, ?> single) {
            Object endpoint = single.get("endpoint");
            sources.add(new CustomDataSource("main", endpoint == null ? "/" : String.valueOf(endpoint), "GET", null));
        }
        return sources;
    }

    /** Whether any source of the widget changes something (anything but GET): those need the right to run actions. */
    public static boolean anyWrites(Map<String, Object> settings) {
        return of(settings).stream().anyMatch(source -> !source.reads());
    }

    /** Data is read with GET, or with POST for APIs that take the question in the body. */
    private static String method(Object value) {
        String method = value == null ? "GET" : String.valueOf(value).trim().toUpperCase(Locale.ROOT);
        return "POST".equals(method) ? "POST" : "GET";
    }
}
