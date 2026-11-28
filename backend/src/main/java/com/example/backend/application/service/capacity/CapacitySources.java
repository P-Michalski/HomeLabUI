package com.example.backend.application.service.capacity;

import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.WidgetType;

import java.util.*;
import java.util.function.Function;
import java.util.stream.Stream;

/**
 * Where each integration's storage usage comes from: an existing widget, and a rule that turns its data into readings.
 * Like UpdateSources, the rules see plain maps and lists, so they are tested with answer shapes alone.
 */
public final class CapacitySources {
    private CapacitySources() {
    }

    /**
     * How full one storage is now.
     *
     * @param key             identifies the storage within its integration
     * @param kind            STORAGE (Proxmox), POOL (ZFS pool), DATASTORE (backups) or DISK
     * @param serviceEstimate when the service itself expects it to be full (seconds), if it says
     */
    public record Reading(String key, String label, String kind, double used, double total, Long serviceEstimate) {
    }

    public record Source(WidgetType widget, Function<Object, List<Reading>> read) {
    }

    private static final Map<IntegrationType, List<Source>> SOURCES = new EnumMap<>(IntegrationType.class);

    static {
        // Each node's local storage, and shared storage once. Storage that is offline has no usable numbers.
        SOURCES.put(IntegrationType.PROXMOX, List.of(new Source(WidgetType.PROXMOX_STORAGE, data -> list(data)
                .filter(storage -> Boolean.TRUE.equals(storage.get("available")) && number(storage.get("total")) > 0)
                .map(storage -> {
                    String node = text(storage, "node");
                    String name = text(storage, "name");
                    return new Reading("storage/" + (node == null ? "shared" : node) + "/" + name, node == null ? name : node + " / " + name,
                            "STORAGE", number(storage.get("used")), number(storage.get("total")), null);
                })
                .toList())));
        SOURCES.put(IntegrationType.TRUENAS, List.of(new Source(WidgetType.TRUENAS_POOLS, data -> list(data)
                .filter(pool -> number(pool.get("size")) > 0)
                .map(pool -> new Reading("pool/" + text(pool, "name"), text(pool, "name"), "POOL", number(pool.get("allocated")),
                        number(pool.get("size")), null))
                .toList())));
        // PBS estimates the day a datastore will be full itself; it is shown next to HomeLabUI's own estimate.
        SOURCES.put(IntegrationType.PROXMOX_BACKUP_SERVER, List.of(new Source(WidgetType.PBS_DATASTORES, data -> list(data)
                .filter(store -> number(store.get("total")) > 0)
                .map(store -> new Reading("datastore/" + text(store, "name"), text(store, "name"), "DATASTORE", number(store.get("used")),
                        number(store.get("total")), store.get("estimatedFull") instanceof Number full && full.longValue() > 0 ? full.longValue() : null))
                .toList())));
        SOURCES.put(IntegrationType.IMMICH, List.of(new Source(WidgetType.IMMICH_STORAGE, data -> one(data)
                .filter(storage -> number(storage.get("diskTotal")) > 0)
                .map(storage -> new Reading("disk", "Library disk", "DISK", number(storage.get("diskUsed")), number(storage.get("diskTotal")), null))
                .toList())));
    }

    public static List<Source> of(IntegrationType type) {
        return SOURCES.getOrDefault(type, List.of());
    }

    public static Set<IntegrationType> types() {
        return SOURCES.keySet();
    }

    @SuppressWarnings("unchecked")
    private static Stream<Map<String, Object>> list(Object data) {
        if (!(data instanceof List<?> list)) return Stream.empty();
        return list.stream().filter(Map.class::isInstance).map(item -> (Map<String, Object>) item);
    }

    @SuppressWarnings("unchecked")
    private static Stream<Map<String, Object>> one(Object data) {
        return data instanceof Map<?, ?> map ? Stream.of((Map<String, Object>) map) : Stream.empty();
    }

    private static String text(Map<String, Object> map, String key) {
        Object value = map.get(key);
        return value == null ? null : String.valueOf(value);
    }

    private static double number(Object value) {
        return value instanceof Number number ? number.doubleValue() : 0;
    }
}
