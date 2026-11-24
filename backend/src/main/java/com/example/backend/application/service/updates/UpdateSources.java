package com.example.backend.application.service.updates;

import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.WidgetType;

import java.util.*;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Where each integration's pending updates come from: the data of an existing widget, read through the shared widget
 * cache, and how to turn it into updates. Like ProblemSources, the rules see the data as plain maps and lists, so they
 * are tested with answer shapes alone.
 * <p>
 * An update that can be installed names the widget action that installs it; the action is run through the
 * integration's adapter, with the same checks as a widget button.
 */
public final class UpdateSources {
    private UpdateSources() {
    }

    /** What a rule finds. {@code action} and {@code params} stay on the server; the browser only learns that it is installable. */
    public record Found(String key, String kind, String target, String current, String available, boolean important, String notesUrl,
                        String detail, String action, Map<String, Object> params, String howTo) {
        public Found {
            params = params == null ? Map.of() : Map.copyOf(params);
        }

        static Found of(String key, String kind, String target, String current, String available) {
            return new Found(key, kind, target, current, available, isMajor(current, available), null, null, null, null, null);
        }

        Found notes(String url) {
            return new Found(key, kind, target, current, available, important, url, detail, action, params, howTo);
        }

        Found detail(String text) {
            return new Found(key, kind, target, current, available, important, notesUrl, text, action, params, howTo);
        }

        Found important(boolean value) {
            return new Found(key, kind, target, current, available, value, notesUrl, detail, action, params, howTo);
        }

        Found installedBy(String widgetAction, Map<String, Object> actionParams) {
            return new Found(key, kind, target, current, available, important, notesUrl, detail, widgetAction, actionParams, null);
        }

        /** How to install it by hand when HomeLabUI cannot: a code the page explains in the user's language. */
        Found howTo(String code) {
            return action != null ? this : new Found(key, kind, target, current, available, important, notesUrl, detail, null, null, code);
        }
    }

    public record Source(WidgetType widget, Function<Object, List<Found>> read) {
    }

    private static final Map<IntegrationType, List<Source>> SOURCES = new EnumMap<>(IntegrationType.class);
    private static final Pattern VERSION = Pattern.compile("(\\d+)(?:\\.(\\d+))?");
    /**
     * Database images. A new major version of a database usually cannot open the old data files (Postgres 18 refuses
     * a Postgres 17 data directory), so it is never offered with one click; other updates of a database say "back up
     * first". Learnt in the test lab, where a one-click Postgres 17 → 18 left Miniflux's database in a restart loop.
     */
    private static final Pattern DATABASE_IMAGE = Pattern.compile(
            "(?i)(^|/)(postgres|postgis|timescaledb|mysql|mariadb|percona|mongo|influxdb|redis|valkey|elasticsearch|opensearch|clickhouse|couchdb|neo4j|cockroach)[^/]*$");

    /** Home Assistant update entities; nothing else may reach update.install. */
    private static final Pattern UPDATE_ENTITY = Pattern.compile("update\\.[a-z0-9_]+");

    static {
        // Operating system packages per server; many Proxmox packages at once usually mean a new point release.
        SOURCES.put(IntegrationType.PROXMOX, List.of(new Source(WidgetType.PROXMOX_UPDATES, data -> {
            // Proxmox lists pending packages only to tokens with Sys.Modify; without it every server is "unavailable",
            // which must not read as "up to date".
            if (rows(data).findAny().isPresent() && rows(data).noneMatch(node -> Boolean.TRUE.equals(node.get("available")))) {
                throw new IllegalStateException("Proxmox does not show pending updates to this token: it needs the Sys.Modify privilege.");
            }
            return rows(data)
                .filter(node -> Boolean.TRUE.equals(node.get("available")) && number(node.get("total")) > 0)
                .map(node -> Found.of("node/" + text(node, "node"), "HOST", text(node, "node"), null, number(node.get("total")) + " packages")
                        .detail(number(node.get("proxmoxPackages")) > 0 ? number(node.get("proxmoxPackages")) + " Proxmox packages" : null)
                        .important(number(node.get("proxmoxPackages")) > 0 || number(node.get("total")) >= 20)
                        .howTo("PROXMOX_SHELL"))
                .toList();
        })));
        SOURCES.put(IntegrationType.WHATS_UP_DOCKER, List.of(new Source(WidgetType.WHATS_UP_DOCKER_CONTAINERS, data -> rows(data)
                .filter(container -> Boolean.TRUE.equals(container.get("updateAvailable")))
                .map(container -> {
                    // A "digest" update is a new image under the same tag; its "version" is a sha256 nobody can read.
                    boolean digest = "digest".equals(text(container, "updateKind"));
                    Found found = Found.of("container/" + text(container, "name"), "CONTAINER", text(container, "name"),
                                    text(container, "current"), digest ? "new image" : text(container, "available"))
                            .important("major".equals(text(container, "difference")))
                            .detail(digest ? "Same tag" : text(container, "image"));
                    String trigger = text(container, "updateTrigger");
                    boolean database = DATABASE_IMAGE.matcher(String.valueOf(text(container, "image"))).find();
                    if (database && found.important()) return found.howTo("DATABASE_MAJOR");
                    if (database) found = found.detail("Database: back up first");
                    return trigger != null && text(container, "id") != null
                            ? found.installedBy("update", Map.of("id", text(container, "id"), "trigger", trigger))
                            : found.howTo("WUD_TRIGGER");
                })
                .toList())));
        SOURCES.put(IntegrationType.HOME_ASSISTANT, List.of(new Source(WidgetType.HOME_ASSISTANT_UPDATES, data -> rows(data)
                .filter(update -> !Boolean.TRUE.equals(update.get("installing")))
                .map(update -> {
                    Found found = Found.of("entity/" + text(update, "entityId"), "APP", text(update, "name"), text(update, "installed"), text(update, "latest"));
                    return UPDATE_ENTITY.matcher(String.valueOf(text(update, "entityId"))).matches()
                            ? found.installedBy("install-update", Map.of("entityId", text(update, "entityId"))) : found;
                })
                .toList())));
        SOURCES.put(IntegrationType.ADGUARD_HOME, List.of(new Source(WidgetType.ADGUARD_UPDATER, data -> one(data)
                .filter(update -> Boolean.TRUE.equals(update.get("updateAvailable")))
                .map(update -> {
                    Found found = Found.of("self", "SERVICE", "AdGuard Home", text(update, "currentVersion"), text(update, "newVersion"));
                    return Boolean.TRUE.equals(update.get("canAutoUpdate")) ? found.installedBy("UPDATE_SYSTEM", Map.of())
                            : found.howTo("CONTAINER_IMAGE");
                })
                .toList())));
        SOURCES.put(IntegrationType.PIHOLE, List.of(new Source(WidgetType.PIHOLE_UPDATES, data -> rows(data)
                .filter(component -> Boolean.TRUE.equals(component.get("updateAvailable")))
                .map(component -> Found.of("component/" + text(component, "name"), "COMPONENT", "Pi-hole " + text(component, "name"),
                        text(component, "installed"), text(component, "latest")).howTo("PIHOLE_UP"))
                .toList())));
        SOURCES.put(IntegrationType.NEXTCLOUD, List.of(new Source(WidgetType.NEXTCLOUD_UPDATES, data -> one(data).flatMap(updates -> Stream.concat(
                        Stream.ofNullable(text(updates, "availableVersion")).filter(version -> !version.isBlank())
                                .map(version -> Found.of("self", "SERVICE", "Nextcloud", text(updates, "version"), version).howTo("NEXTCLOUD_UPDATER")),
                        list(updates.get("appUpdates")).map(app -> Found.of("app/" + text(app, "name"), "APP", text(app, "name"), null, text(app, "version"))
                                .howTo("NEXTCLOUD_APPS"))))
                .toList())));
        SOURCES.put(IntegrationType.TECHNITIUM, List.of(new Source(WidgetType.TECHNITIUM_UPDATES, data -> self(data, "Technitium DNS",
                "updateAvailable", "version", "latestVersion", null))));
        SOURCES.put(IntegrationType.TRUENAS, List.of(
                new Source(WidgetType.TRUENAS_UPDATES, data -> one(data)
                        .filter(status -> text(status, "newVersion") != null && !text(status, "newVersion").isBlank())
                        .map(status -> Found.of("self", "SERVICE", "TrueNAS", text(status, "currentVersion"), text(status, "newVersion"))
                                .notes(text(status, "releaseNotesUrl")).detail(text(status, "train")).howTo("TRUENAS_SYSTEM"))
                        .toList()),
                // The apps widget holds {dockerStatus, apps: [...]}. TrueNAS upgrades an app itself (app.upgrade, a job).
                new Source(WidgetType.TRUENAS_APPS, data -> one(data).flatMap(overview -> list(overview.get("apps")))
                        .filter(app -> Boolean.TRUE.equals(app.get("upgradeAvailable")) || Boolean.TRUE.equals(app.get("imageUpdatesAvailable")))
                        .map(app -> Found.of("app/" + text(app, "name"), "APP", text(app, "name"), text(app, "version"),
                                        Boolean.TRUE.equals(app.get("upgradeAvailable")) ? "new version" : "new image")
                                .installedBy("upgrade-app", Map.of("name", text(app, "name"))))
                        .toList())));
        SOURCES.put(IntegrationType.IMMICH, List.of(new Source(WidgetType.IMMICH_VERSION, data -> one(data)
                .filter(version -> Boolean.TRUE.equals(version.get("updateAvailable")))
                .map(version -> Found.of("self", "SERVICE", "Immich", text(version, "current"), text(version, "latest")).notes(text(version, "releaseUrl"))
                        .howTo("CONTAINER_IMAGE"))
                .toList())));
        SOURCES.put(IntegrationType.PULSE, List.of(new Source(WidgetType.PULSE_UPDATES, data -> one(data)
                .filter(status -> Boolean.TRUE.equals(status.get("newer")))
                .map(status -> Found.of("self", "SERVICE", "Pulse", text(status, "running"), text(status, "latest"))
                        .detail(Boolean.TRUE.equals(status.get("managedExternally")) ? "Managed outside Pulse" : null).howTo("CONTAINER_IMAGE"))
                .toList())));
        SOURCES.put(IntegrationType.JELLYFIN, List.of(new Source(WidgetType.JELLYFIN_OVERVIEW, data -> self(data, "Jellyfin",
                "updateAvailable", "version", null, null))));
        SOURCES.put(IntegrationType.PORTAINER, List.of(new Source(WidgetType.PORTAINER_OVERVIEW, data -> self(data, "Portainer",
                "updateAvailable", "version", null, null))));
        SOURCES.put(IntegrationType.JELLYSEERR, List.of(new Source(WidgetType.JELLYSEERR_OVERVIEW, data -> self(data, "Jellyseerr",
                "updateAvailable", "version", null, null))));
        SOURCES.put(IntegrationType.AUTHENTIK, List.of(new Source(WidgetType.AUTHENTIK_OVERVIEW, data -> self(data, "authentik",
                "outdated", "version", "latestVersion", null))));
        SOURCES.put(IntegrationType.GRAFANA, List.of(new Source(WidgetType.GRAFANA_OVERVIEW, data -> self(data, "Grafana",
                "updateAvailable", "version", "latestVersion", null))));
        SOURCES.put(IntegrationType.FRIGATE, List.of(new Source(WidgetType.FRIGATE_OVERVIEW, data -> self(data, "Frigate",
                "updateAvailable", "version", "latestVersion", null))));
        // Only Tailscale's own server knows client versions; each device updates itself (tailscale update, or its app store).
        SOURCES.put(IntegrationType.TAILSCALE, List.of(new Source(WidgetType.TAILSCALE_DEVICES, data -> rows(data)
                .filter(device -> Boolean.TRUE.equals(device.get("updateAvailable")))
                .map(device -> Found.of("device/" + firstOf(text(device, "hostname"), text(device, "name")), "DEVICE", text(device, "name"),
                        text(device, "clientVersion"), "newer client").detail(text(device, "os")).howTo("TAILSCALE_CLIENT"))
                .toList())));
        SOURCES.put(IntegrationType.WG_EASY, List.of(new Source(WidgetType.WG_EASY_OVERVIEW, data -> self(data, "wg-easy",
                "updateAvailable", "version", "latestVersion", null))));
        // An agent older than the hub is updated where it runs (a new image, or the binary's own update command).
        SOURCES.put(IntegrationType.BESZEL, List.of(new Source(WidgetType.BESZEL_SYSTEMS, data -> rows(data)
                .filter(system -> Boolean.TRUE.equals(system.get("outdatedAgent")))
                .map(system -> Found.of("agent/" + text(system, "id"), "DEVICE", text(system, "name"), text(system, "agentVersion"),
                        "version of the hub").detail(text(system, "host")).howTo("BESZEL_AGENT"))
                .toList())));
        SOURCES.put(IntegrationType.DOCKGE, List.of(new Source(WidgetType.DOCKGE_OVERVIEW, data -> self(data, "Dockge",
                "updateAvailable", "version", "latestVersion", null))));
        SOURCES.put(IntegrationType.BAZARR, List.of(new Source(WidgetType.BAZARR_OVERVIEW, data -> self(data, "Bazarr",
                "updateAvailable", "version", "latestVersion", null))));
        SOURCES.put(IntegrationType.HOMEBOX, List.of(new Source(WidgetType.HOMEBOX_OVERVIEW, data -> self(data, "Homebox",
                "updateAvailable", "version", "latestVersion", null))));
        SOURCES.put(IntegrationType.UNIFI, List.of(
                new Source(WidgetType.UNIFI_OVERVIEW, data -> self(data, "UniFi Network", "updateAvailable", "version", null, null).stream()
                        .map(found -> found.howTo("UNIFI_CONTROLLER")).toList()),
                // Only devices that are online can be upgraded; the controller picks the firmware.
                new Source(WidgetType.UNIFI_DEVICES, data -> rows(data)
                        .filter(device -> Boolean.TRUE.equals(device.get("upgradable")))
                        .map(device -> {
                            Found found = Found.of("device/" + text(device, "mac"), "DEVICE", firstOf(text(device, "name"), text(device, "mac")),
                                    text(device, "version"), "new firmware").detail(text(device, "model"));
                            return number(device.get("state")) == 1 ? found.installedBy("upgrade", Map.of("mac", text(device, "mac"))) : found.howTo("DEVICE_OFFLINE");
                        })
                        .toList())));
    }

    /** The sources of one integration type; empty when it reports no updates. */
    public static List<Source> of(IntegrationType type) {
        return SOURCES.getOrDefault(type, List.of());
    }

    /** The service itself, from a flag and its version fields. */
    private static List<Found> self(Object data, String name, String flag, String current, String latest, String notes) {
        return one(data).filter(map -> Boolean.TRUE.equals(map.get(flag)))
                .map(map -> Found.of("self", "SERVICE", name, text(map, current), latest == null ? null : text(map, latest))
                        .notes(notes == null ? null : text(map, notes)).howTo("CONTAINER_IMAGE"))
                .toList();
    }

    /** A newer major version (first number), or a new 0.x minor version, is worth looking at first. */
    static boolean isMajor(String current, String available) {
        int[] from = version(current);
        int[] to = version(available);
        if (from == null || to == null) return false;
        if (to[0] != from[0]) return to[0] > from[0];
        return from[0] == 0 && to[1] > from[1];
    }

    private static int[] version(String text) {
        if (text == null) return null;
        Matcher matcher = VERSION.matcher(text);
        if (!matcher.find()) return null;
        return new int[]{Integer.parseInt(matcher.group(1)), matcher.group(2) == null ? 0 : Integer.parseInt(matcher.group(2))};
    }

    @SuppressWarnings("unchecked")
    private static Stream<Map<String, Object>> rows(Object data) {
        Object list = data instanceof Map<?, ?> map && map.get("rows") instanceof List<?> rows ? rows : data;
        return list(list);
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

    private static long number(Object value) {
        return value instanceof Number number ? number.longValue() : 0;
    }

    private static String firstOf(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) return value;
        }
        return null;
    }
}
