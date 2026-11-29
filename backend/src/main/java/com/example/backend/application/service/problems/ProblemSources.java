package com.example.backend.application.service.problems;

import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.WidgetType;

import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Where to look for problems: widget data that lists alerts or failures, and how to read it.
 *
 * The readers work on the same JSON the dashboard receives (plain maps and lists) and pick the same rows
 * the widgets mark red or yellow, with the same titles, so a problem looks the same in a widget, in the
 * problem log and in a notification, and problems recorded before keep their identity.
 */
public final class ProblemSources {
    private ProblemSources() {
    }

    /** One thing that needs attention. Severity is "bad" or "warning". */
    /**
     * One problem a source found. The problem log tells problems apart by their title with the numbers left out,
     * unless a key is given: for things whose titles can match (two unnamed devices from one maker), the key says
     * which one it is.
     */
    public record Found(String severity, String title, String detail, String key) {
        public Found(String severity, String title, String detail) {
            this(severity, title, detail, null);
        }
    }

    public record Source(WidgetType widgetType, Function<Object, List<Found>> read) {
    }

    private static final long HOUR = 3600;
    private static final DateTimeFormatter SHORT_DATE_TIME = DateTimeFormatter.ofPattern("dd MMM, HH:mm", Locale.UK);
    private static final Set<String> FAILED_EXECUTIONS = Set.of("error", "crashed");
    private static final Set<String> TRUENAS_LEVELS = Set.of("CRITICAL", "ALERT", "EMERGENCY", "ERROR", "WARNING");
    private static final double FRIGATE_SLOW_INFERENCE_MS = 100;
    private static final Set<String> GRAFANA_CRITICAL = Set.of("critical", "high", "error", "page", "p1");
    private static final long DAY = 86_400;
    private static final long WEEK = 7 * DAY;
    private static final Pattern EXIT_CODE = Pattern.compile("Exited \\((\\d+)\\)");
    private static final Map<String, String> TORRENT_GROUPS = Map.of("downloading", "warning", "problem", "bad");

    private static final Map<IntegrationType, List<Source>> SOURCES = new EnumMap<>(IntegrationType.class);

    static {
        SOURCES.put(IntegrationType.ALERTMANAGER, List.of(new Source(WidgetType.ALERTMANAGER_ALERTS, data -> items(data)
                .filter(alert -> "active".equals(text(alert, "state")))
                .map(alert -> new Found("critical".equals(text(alert, "severity")) ? "bad" : "warning", text(alert, "name"),
                        detail(firstOf(text(alert, "instance"), text(alert, "severity")), date(alert.get("since")))))
                .toList())));
        SOURCES.put(IntegrationType.PROMETHEUS, List.of(
                new Source(WidgetType.PROMETHEUS_ALERTS, data -> items(data)
                        .map(alert -> new Found("firing".equals(text(alert, "state")) ? "bad" : "warning", text(alert, "name"),
                                detail(text(alert, "severity"), text(alert, "state"), date(alert.get("activeSince")))))
                        .toList()),
                new Source(WidgetType.PROMETHEUS_DOWN_TARGETS, data -> items(data)
                        .filter(target -> "down".equals(text(target, "health")))
                        .map(target -> new Found("bad", text(target, "instance"), detail(text(target, "job"), text(target, "health"))))
                        .toList())));
        SOURCES.put(IntegrationType.PULSE, List.of(new Source(WidgetType.PULSE_ALERTS, data -> items(data)
                .map(alert -> new Found("critical".equals(text(alert, "level")) ? "bad" : "warning",
                        firstOf(text(alert, "message"), text(alert, "resource"), text(alert, "id")),
                        detail(Boolean.TRUE.equals(alert.get("acknowledged")) ? "acknowledged" : null, date(alert.get("since")))))
                .toList())));
        SOURCES.put(IntegrationType.CHANGEDETECTION, List.of(new Source(WidgetType.CHANGEDETECTION_ERRORS, data -> items(data)
                .filter(watch -> !isBlank(text(watch, "error")))
                .map(watch -> new Found("bad", text(watch, "name"), watch.get("lastChanged") != null
                        ? "Changed " + date(watch.get("lastChanged"))
                        : Boolean.TRUE.equals(watch.get("paused")) ? "Paused" : "Checked " + date(watch.get("lastChecked"))))
                .toList())));
        SOURCES.put(IntegrationType.N8N, List.of(new Source(WidgetType.N8N_FAILED_EXECUTIONS, data -> items(data)
                .filter(execution -> FAILED_EXECUTIONS.contains(text(execution, "status")))
                .map(execution -> new Found("bad", firstOf(text(execution, "workflow"), "Deleted workflow"),
                        detail(text(execution, "mode"), text(execution, "status"), date(execution.get("started")))))
                .toList())));
        SOURCES.put(IntegrationType.QBITTORRENT, List.of(new Source(WidgetType.QBITTORRENT_PROBLEMS, ProblemSources::torrents)));
        SOURCES.put(IntegrationType.TRANSMISSION, List.of(new Source(WidgetType.TRANSMISSION_PROBLEMS, ProblemSources::torrents)));
        SOURCES.put(IntegrationType.SYNCTHING, List.of(new Source(WidgetType.SYNCTHING_ERRORS, data -> items(data)
                .map(entry -> new Found("bad", text(entry, "message"), date(entry.get("time"))))
                .toList())));
        SOURCES.put(IntegrationType.TRAEFIK, List.of(new Source(WidgetType.TRAEFIK_PROBLEMS, data -> items(data)
                .map(problem -> new Found("bad", text(problem, "name"), detail(text(problem, "kind"), text(problem, "detail"))))
                .toList())));
        SOURCES.put(IntegrationType.UPTIME_KUMA, List.of(new Source(WidgetType.UPTIME_KUMA_PROBLEMS, data -> items(data)
                .filter(monitor -> "DOWN".equals(text(monitor, "status")) || "PENDING".equals(text(monitor, "status")))
                .map(monitor -> new Found("DOWN".equals(text(monitor, "status")) ? "bad" : "warning", text(monitor, "name"), text(monitor, "status")))
                .toList())));
        SOURCES.put(IntegrationType.PORTAINER, List.of(new Source(WidgetType.PORTAINER_STOPPED_CONTAINERS, data -> items(data)
                .filter(container -> !"running".equals(text(container, "state")) || "unhealthy".equals(text(container, "health")))
                .map(container -> new Found(containerFailed(container) ? "bad" : "warning", text(container, "name"),
                        detail(text(container, "environment"), firstOf(text(container, "status"), text(container, "state")))))
                .toList())));
        // Only the newest test counts: an old failure is history, not an ongoing problem.
        SOURCES.put(IntegrationType.SPEEDTEST_TRACKER, List.of(new Source(WidgetType.SPEEDTEST_RESULTS, data -> items(data).limit(1)
                .filter(result -> "failed".equals(text(result, "status")) || Boolean.FALSE.equals(result.get("healthy")))
                .map(result -> "failed".equals(text(result, "status"))
                        ? new Found("bad", "Speed test failed", text(result, "server"))
                        : new Found("warning", "Speed below the thresholds", detail(megabits(result.get("downloadBits")) + " down",
                        megabits(result.get("uploadBits")) + " up")))
                .toList())));
        SOURCES.put(IntegrationType.SCRUTINY, List.of(new Source(WidgetType.SCRUTINY_DISKS, data -> items(data)
                .filter(disk -> disk.get("status") instanceof Number status && status.intValue() != 0)
                .map(disk -> new Found("bad", text(disk, "host") + " " + text(disk, "device") + " (" + text(disk, "model") + ")",
                        ((Number) disk.get("status")).intValue() == 2 ? "Failed Scrutiny's thresholds" : "Failed its SMART check"))
                .toList())));
        SOURCES.put(IntegrationType.PROXMOX_BACKUP_SERVER, List.of(
                // Failed tasks of the last day; older ones are history.
                new Source(WidgetType.PBS_TASKS, data -> rows(data)
                        .filter(task -> isFailedTask(text(task, "status")) && secondsAgo(task.get("started")) < DAY)
                        .map(task -> new Found("bad", text(task, "type") + " " + firstOf(text(task, "target"), ""), text(task, "status")))
                        .toList()),
                new Source(WidgetType.PBS_DATASTORES, data -> items(data)
                        .filter(store -> !isBlank(text(store, "error")) || usedShare(store) >= 0.9)
                        .map(store -> !isBlank(text(store, "error"))
                                ? new Found("bad", "Datastore " + text(store, "name"), text(store, "error"))
                                : new Found("warning", "Datastore " + text(store, "name") + " is almost full", Math.round(usedShare(store) * 100) + "% used"))
                        .toList()),
                new Source(WidgetType.PBS_BACKUP_GROUPS, data -> items(data)
                        .filter(group -> secondsAgo(group.get("lastBackup")) > WEEK)
                        .map(group -> new Found("warning", "No backup of " + text(group, "type") + "/" + text(group, "id") + " for a week", text(group, "datastore")))
                        .toList())));
        // Devices that are adopted but not connected (state 0, or 6: heartbeat missed). Pending adoption is not a problem.
        SOURCES.put(IntegrationType.UNIFI, List.of(new Source(WidgetType.UNIFI_DEVICES, data -> rows(data)
                .filter(device -> device.get("state") instanceof Number state && (state.intValue() == 0 || state.intValue() == 6))
                .map(device -> new Found("bad", firstOf(text(device, "name"), text(device, "mac"), "UniFi device") + " is offline",
                        firstOf(text(device, "model"), text(device, "ip"), "")))
                .toList())));
        SOURCES.put(IntegrationType.NUT, List.of(new Source(WidgetType.NUT_UPS_LIST, data -> items(data)
                .flatMap(ups -> upsProblems(ups).stream()).toList())));
        // Late checks are warnings; checks that missed their grace time too, or reported a failure, are down.
        SOURCES.put(IntegrationType.HEALTHCHECKS, List.of(new Source(WidgetType.HEALTHCHECKS_CHECKS, data -> items(data)
                .filter(check -> "down".equals(text(check, "status")) || "grace".equals(text(check, "status")))
                .map(check -> "down".equals(text(check, "status"))
                        ? new Found("bad", text(check, "name") + " is down", "Last ping " + date(check.get("lastPing")))
                        : new Found("warning", text(check, "name") + " is late", "Last ping " + date(check.get("lastPing"))))
                .toList())));
        // Files Paperless could not add, until someone dismisses them in Paperless or on the dashboard.
        SOURCES.put(IntegrationType.PAPERLESS, List.of(new Source(WidgetType.PAPERLESS_TASKS, data -> rows(data)
                .filter(task -> "FAILURE".equals(text(task, "status")))
                .map(task -> new Found("bad", "Could not add " + firstOf(text(task, "fileName"), "a document"), text(task, "result")))
                .toList())));
        // A request that was approved but could not be sent to Radarr or Sonarr.
        SOURCES.put(IntegrationType.JELLYSEERR, List.of(new Source(WidgetType.JELLYSEERR_REQUESTS, data -> rows(data)
                .filter(request -> request.get("status") instanceof Number status && status.intValue() == 4)
                .map(request -> new Found("bad", "Request for " + text(request, "title") + " failed", "Requested by " + text(request, "requestedBy")))
                .toList())));
        // Stopped with an error code, unhealthy, restarting or dead. Stopped cleanly (exit code 0) is not a problem.
        SOURCES.put(IntegrationType.DOCKER, List.of(new Source(WidgetType.DOCKER_CONTAINERS, data -> items(data)
                .filter(container -> containerFailed(container) || "restarting".equals(text(container, "state")) || "dead".equals(text(container, "state")))
                .map(container -> new Found(containerFailed(container) || "dead".equals(text(container, "state")) ? "bad" : "warning", text(container, "name"),
                        detail(text(container, "project"), firstOf(text(container, "status"), text(container, "state")))))
                .toList())));
        SOURCES.put(IntegrationType.AUTHENTIK, List.of(
                // Someone guessing a password: three or more failed sign-ins for one user within an hour.
                new Source(WidgetType.AUTHENTIK_SIGN_INS, data -> {
                    Map<String, Long> failures = new TreeMap<>();
                    rows(data).filter(signIn -> "login_failed".equals(text(signIn, "action")) && secondsAgo(signIn.get("time")) < HOUR)
                            .forEach(signIn -> failures.merge(firstOf(text(signIn, "user"), "?"), 1L, Long::sum));
                    return failures.entrySet().stream().filter(user -> user.getValue() >= 3)
                            .map(user -> new Found("warning", user.getValue() + " failed sign-ins for " + user.getKey(), "In the last hour"))
                            .toList();
                }),
                new Source(WidgetType.AUTHENTIK_OUTPOSTS, data -> rows(data)
                        .filter(outpost -> Boolean.FALSE.equals(outpost.get("connected")))
                        .map(outpost -> new Found("bad", "Outpost " + text(outpost, "name") + " is not connected",
                                outpost.get("lastSeen") == null ? "Never connected" : "Last seen " + date(outpost.get("lastSeen"))))
                        .toList())));
        SOURCES.put(IntegrationType.GRAFANA, List.of(
                // Grafana's own alert rules: a firing rule is as serious as its severity label says; a rule that cannot be evaluated is a warning.
                new Source(WidgetType.GRAFANA_ALERTS, data -> rows(data)
                        .filter(rule -> "firing".equals(text(rule, "state")) || "error".equals(text(rule, "state")))
                        .map(rule -> "error".equals(text(rule, "state"))
                                ? new Found("warning", "Alert rule " + text(rule, "name") + " cannot be evaluated", text(rule, "folder"))
                                : new Found(GRAFANA_CRITICAL.contains(Objects.toString(text(rule, "severity"), "").toLowerCase(Locale.ROOT)) ? "bad" : "warning",
                                        text(rule, "name"), firstOf(text(rule, "summary"), text(rule, "folder"))))
                        .toList()),
                new Source(WidgetType.GRAFANA_DATASOURCES, data -> rows(data)
                        .filter(source -> Boolean.FALSE.equals(source.get("healthy")))
                        .map(source -> new Found("warning", "Datasource " + text(source, "name") + " is not working", text(source, "message")))
                        .toList())));
        // Accounts that can open a vault with a password alone.
        SOURCES.put(IntegrationType.VAULTWARDEN, List.of(new Source(WidgetType.VAULTWARDEN_USERS, data -> {
            List<String> withoutTwoStep = rows(data).filter(user -> "ACTIVE".equals(text(user, "status")) && !Boolean.TRUE.equals(user.get("twoStep")))
                    .map(user -> firstOf(text(user, "email"), text(user, "name"))).toList();
            return withoutTwoStep.isEmpty() ? List.of() : List.of(new Found("warning",
                    withoutTwoStep.size() == 1 ? "1 account without two-step login" : withoutTwoStep.size() + " accounts without two-step login",
                    String.join(", ", withoutTwoStep)));
        })));
        SOURCES.put(IntegrationType.FRIGATE, List.of(
                // A camera without frames records nothing; a poor connection drops frames.
                new Source(WidgetType.FRIGATE_CAMERAS, data -> rows(data)
                        .filter(camera -> Boolean.FALSE.equals(camera.get("online")) || "poor".equals(text(camera, "quality")))
                        .map(camera -> Boolean.FALSE.equals(camera.get("online"))
                                ? new Found("bad", "Camera " + text(camera, "name") + " has no picture", "No frames from the camera")
                                : new Found("warning", "Camera " + text(camera, "name") + " has a poor connection",
                                        camera.get("reconnectsLastHour") instanceof Number reconnects ? reconnects + " reconnects in the last hour" : null))
                        .toList()),
                // Frigate's own warnings: a detector too slow to keep up, too little shared memory, recordings filling the disk.
                new Source(WidgetType.FRIGATE_OVERVIEW, data -> one(data).<Found>mapMulti((overview, found) -> {
                    if (overview.get("inferenceMs") instanceof Number ms && ms.doubleValue() > FRIGATE_SLOW_INFERENCE_MS) {
                        found.accept(new Found("warning", "Frigate detector is slow", "Inference takes " + Math.round(ms.doubleValue()) + " ms"));
                    }
                    if (Boolean.TRUE.equals(overview.get("shmTooSmall"))) {
                        found.accept(new Found("warning", "Frigate needs more shared memory", "Raise shm_size of the container"));
                    }
                    if (overview.get("recordingsUsedPercent") instanceof Number used && used.doubleValue() >= 90) {
                        found.accept(new Found("warning", "Frigate storage is almost full", Math.round(used.doubleValue()) + "% used"));
                    }
                }).toList())));
        // Devices that announced on their availability topic (usually as their last will) that they went offline.
        SOURCES.put(IntegrationType.MQTT, List.of(new Source(WidgetType.MQTT_DEVICES, data -> rows(data)
                .filter(device -> Boolean.FALSE.equals(device.get("online")))
                .map(device -> new Found("warning", text(device, "name") + " is offline", text(device, "topic")))
                .toList())));
        SOURCES.put(IntegrationType.HEADSCALE, List.of(new Source(WidgetType.HEADSCALE_NODES, ProblemSources::tailnetProblems)));
        SOURCES.put(IntegrationType.TAILSCALE, List.of(new Source(WidgetType.TAILSCALE_DEVICES, ProblemSources::tailnetProblems)));
        // An expired client can no longer connect; a disabled one was turned off on purpose.
        SOURCES.put(IntegrationType.WG_EASY, List.of(new Source(WidgetType.WG_EASY_CLIENTS, data -> rows(data)
                .filter(client -> Boolean.TRUE.equals(client.get("expired")) && Boolean.TRUE.equals(client.get("enabled")))
                .map(client -> new Found("warning", "WireGuard client " + text(client, "name") + " has expired", "Expired " + date(client.get("expires"))))
                .toList())));
        // A plan whose last backup failed, or ended with warnings (some files could not be read).
        SOURCES.put(IntegrationType.BACKREST, List.of(new Source(WidgetType.BACKREST_PLANS, data -> rows(data)
                .filter(plan -> "ERROR".equals(text(plan, "status")) || "WARNING".equals(text(plan, "status")))
                .map(plan -> "ERROR".equals(text(plan, "status"))
                        ? new Found("bad", "Backup " + text(plan, "id") + " failed", "Last run " + date(millisToSeconds(plan.get("lastBackupAt"))))
                        : new Found("warning", "Backup " + text(plan, "id") + " finished with warnings", "Last run " + date(millisToSeconds(plan.get("lastBackupAt")))))
                .toList())));
        // Machines whose agent stopped answering, and alert rules that are firing.
        SOURCES.put(IntegrationType.BESZEL, List.of(
                new Source(WidgetType.BESZEL_SYSTEMS, data -> rows(data)
                        .filter(system -> "down".equals(text(system, "status")))
                        .map(system -> new Found("bad", text(system, "name") + " is down", text(system, "host")))
                        .toList()),
                new Source(WidgetType.BESZEL_ALERTS, data -> rows(data)
                        .filter(alert -> Boolean.TRUE.equals(alert.get("triggered")))
                        .map(alert -> new Found("warning", text(alert, "name") + " alert on " + text(alert, "system"),
                                alert.get("value") == null ? null : "Threshold " + text(alert, "value")))
                        .toList())));
        // Devices set to alert when they go offline and that did; devices nobody has marked as known yet.
        SOURCES.put(IntegrationType.NETALERTX, List.of(new Source(WidgetType.NETALERTX_DEVICES, ProblemSources::networkDeviceProblems)));
        // A stack Dockge manages that is stopped (an unmanaged one is someone else's business).
        SOURCES.put(IntegrationType.DOCKGE, List.of(new Source(WidgetType.DOCKGE_STACKS, data -> rows(data)
                .filter(stack -> Boolean.TRUE.equals(stack.get("managed")) && "STOPPED".equals(text(stack, "status")))
                .map(stack -> new Found("warning", "Stack " + text(stack, "name") + " is stopped", null))
                .toList())));
        // What Bazarr says is wrong with itself, a lost link to Sonarr or Radarr, and providers it had to pause.
        SOURCES.put(IntegrationType.BAZARR, List.of(new Source(WidgetType.BAZARR_OVERVIEW, data -> one(data).<Found>mapMulti((overview, found) -> {
            if (overview.get("health") instanceof List<?> health) health.forEach(issue -> found.accept(new Found("warning", String.valueOf(issue), null)));
            if ("DOWN".equals(text(overview, "sonarr"))) found.accept(new Found("warning", "Bazarr lost its link to Sonarr", null));
            if ("DOWN".equals(text(overview, "radarr"))) found.accept(new Found("warning", "Bazarr lost its link to Radarr", null));
            if (overview.get("throttledProviders") instanceof Number count && count.longValue() > 0) {
                found.accept(new Found("warning", "Bazarr paused " + count + " subtitle providers", "They answered with errors or limits"));
            }
        }).toList())));
        // Warranties that end within a month, and maintenance that is overdue.
        SOURCES.put(IntegrationType.HOMEBOX, List.of(
                new Source(WidgetType.HOMEBOX_WARRANTIES, data -> rows(data)
                        .filter(warranty -> "ENDING".equals(text(warranty, "status")))
                        .map(warranty -> new Found("warning", "Warranty of " + text(warranty, "name") + " ends soon", "Ends " + text(warranty, "expires"), "warranty/" + text(warranty, "id")))
                        .toList()),
                new Source(WidgetType.HOMEBOX_MAINTENANCE, data -> rows(data)
                        .filter(task -> "OVERDUE".equals(text(task, "status")))
                        .map(task -> new Found("warning", text(task, "name") + " on " + text(task, "item") + " is overdue", "Due " + text(task, "scheduled"), "maintenance/" + text(task, "id")))
                        .toList())));
        // An agent that waits for an answer, and a task that failed and nobody has looked at yet.
        SOURCES.put(IntegrationType.ANTIGRAVITY, List.of(new Source(WidgetType.ANTIGRAVITY_TASKS, data -> rows(data)
                .<Found>mapMulti((task, found) -> {
                    String key = "task/" + text(task, "id");
                    if ("NEEDS_INPUT".equals(text(task, "state"))) {
                        found.accept(new Found("warning", "Antigravity task \"" + text(task, "title") + "\" waits for an answer", null, key));
                    } else if ("FAILED".equals(text(task, "state"))) {
                        found.accept(new Found("warning", "Antigravity task \"" + text(task, "title") + "\" failed", text(task, "error"), key));
                    }
                })
                .toList())));
        SOURCES.put(IntegrationType.TRUENAS, List.of(new Source(WidgetType.TRUENAS_ALERTS, data -> items(data)
                .filter(alert -> !Boolean.TRUE.equals(alert.get("dismissed")) && TRUENAS_LEVELS.contains(text(alert, "level")))
                .map(alert -> new Found("WARNING".equals(text(alert, "level")) ? "warning" : "bad", text(alert, "message"), text(alert, "level")))
                .toList())));
    }

    /** NUT status flags that need attention: running on battery, a low or worn battery, overload and shutdown. */
    static List<Found> upsProblems(Map<String, Object> ups) {
        List<String> flags = ups.get("status") instanceof List<?> list ? list.stream().map(String::valueOf).toList() : List.of();
        String name = text(ups, "name");
        String charge = ups.get("charge") instanceof Number number ? Math.round(number.doubleValue()) + "% battery" : null;
        String runtime = ups.get("runtime") instanceof Number number ? Math.round(number.doubleValue() / 60) + " min left" : null;
        List<Found> found = new ArrayList<>();
        if (flags.contains("FSD")) found.add(new Found("bad", name + " is shutting down the machines it powers", detail(charge, runtime)));
        if (flags.contains("OB")) {
            found.add(new Found(flags.contains("LB") ? "bad" : "warning", name + " is running on battery", detail(charge, runtime)));
        } else if (flags.contains("LB")) {
            found.add(new Found("bad", name + " battery is low", detail(charge, runtime)));
        }
        if (flags.contains("RB")) found.add(new Found("warning", name + " needs a new battery", text(ups, "model")));
        if (flags.contains("OVER")) found.add(new Found("bad", name + " is overloaded", ups.get("load") instanceof Number load ? Math.round(load.doubleValue()) + "% load" : null));
        if (flags.contains("OFF")) found.add(new Found("bad", name + " output is off", null));
        if (flags.contains("BYPASS")) found.add(new Found("warning", name + " is on bypass", null));
        return found;
    }

    /** The sources of one integration type; empty when it reports no alerts. */
    public static List<Source> of(IntegrationType type) {
        return SOURCES.getOrDefault(type, List.of());
    }

    /**
     * The part of a title that identifies a problem. Numbers are left out, so "Node memory at 89.0%" and
     * "Node memory at 89.1%" stay one ongoing problem.
     */
    public static String stableTitle(String title) {
        return title.replaceAll("\\d+(?:[.,]\\d+)*", "#");
    }

    /** Unhealthy, or stopped with an error code: Docker writes "Exited (137) 2 minutes ago". A clean stop is only a warning. */
    static boolean containerFailed(Map<String, Object> container) {
        if ("unhealthy".equals(text(container, "health"))) return true;
        Matcher exit = EXIT_CODE.matcher(String.valueOf(text(container, "status")));
        return exit.find() && !"0".equals(exit.group(1));
    }

    /** "OK" and "WARNINGS: n" are fine; anything else is the error text. A running task has none. */
    static boolean isFailedTask(String status) {
        return status != null && !status.equals("OK") && !status.startsWith("WARNINGS");
    }

    private static long secondsAgo(Object epochSeconds) {
        return epochSeconds instanceof Number number ? System.currentTimeMillis() / 1000 - number.longValue() : Long.MAX_VALUE;
    }

    private static double usedShare(Map<String, Object> store) {
        return store.get("total") instanceof Number total && total.doubleValue() > 0 && store.get("used") instanceof Number used
                ? used.doubleValue() / total.doubleValue() : 0;
    }

    private static String megabits(Object bits) {
        return bits instanceof Number number ? Math.round(number.doubleValue() / 1_000_000) + " Mb/s" : "?";
    }

    private static List<Found> torrents(Object data) {
        Object list = data instanceof Map<?, ?> map ? map.get("items") : null;
        return items(list)
                .filter(torrent -> TORRENT_GROUPS.containsKey(text(torrent, "group")))
                .map(torrent -> new Found(TORRENT_GROUPS.get(text(torrent, "group")), text(torrent, "name"),
                        firstOf(text(torrent, "error"), text(torrent, "state"), text(torrent, "group"))))
                .toList();
    }

    /** Like items(), for rows that are named by other fields, such as tasks (type and target). */
    @SuppressWarnings("unchecked")
    private static Stream<Map<String, Object>> rows(Object data) {
        if (!(data instanceof List<?> list)) return Stream.empty();
        return list.stream().filter(Map.class::isInstance).map(item -> (Map<String, Object>) item);
    }

    /**
     * Tailnet nodes: an expired key cuts the node off, one that expires within a week will soon. An offline node is
     * a problem only when it has tags, because tagged nodes are servers; laptops and phones go offline all the time.
     */
    static List<Found> tailnetProblems(Object data) {
        long now = Instant.now().getEpochSecond();
        List<Found> found = new ArrayList<>();
        rows(data).forEach(node -> {
            String name = text(node, "name");
            if (node.get("expires") instanceof Number expires) {
                if (expires.longValue() <= now) {
                    found.add(new Found("bad", "Key of " + name + " has expired", "The node cannot connect until it logs in again"));
                } else if (expires.longValue() <= now + 7 * 24 * 3600) {
                    found.add(new Found("warning", "Key of " + name + " expires soon", "Expires " + date(expires)));
                }
            }
            if (Boolean.FALSE.equals(node.get("online")) && node.get("tags") instanceof List<?> tags && !tags.isEmpty()) {
                found.add(new Found("warning", name + " is offline", tags.stream().map(String::valueOf).collect(java.util.stream.Collectors.joining(", "))));
            }
            if (Boolean.FALSE.equals(node.get("authorized"))) {
                found.add(new Found("warning", name + " waits for approval", "Approve it in the admin console"));
            }
        });
        return found;
    }

    /** A widget that answers with one object, such as an overview. */
    @SuppressWarnings("unchecked")
    private static Stream<Map<String, Object>> one(Object data) {
        return data instanceof Map<?, ?> map ? Stream.of((Map<String, Object>) map) : Stream.empty();
    }

    @SuppressWarnings("unchecked")
    private static Stream<Map<String, Object>> items(Object data) {
        if (!(data instanceof List<?> list)) return Stream.empty();
        return list.stream().filter(Map.class::isInstance).map(item -> (Map<String, Object>) item)
                .filter(item -> !isBlank(titleCandidate(item)));
    }

    /** Rows without anything to call them by are skipped rather than logged as an empty problem. */
    private static String titleCandidate(Map<String, Object> item) {
        return firstOf(text(item, "name"), text(item, "message"), text(item, "instance"), text(item, "resource"),
                text(item, "id"), text(item, "workflow"), item.containsKey("workflow") ? "Deleted workflow" : null);
    }

    private static String text(Map<String, Object> map, String key) {
        Object value = map.get(key);
        return value == null ? null : String.valueOf(value);
    }

    private static String firstOf(String... values) {
        for (String value : values) {
            if (!isBlank(value)) return value;
        }
        return null;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }

    private static String detail(String... parts) {
        String joined = String.join(" · ", Arrays.stream(parts).filter(part -> !isBlank(part)).toList());
        return joined.isEmpty() ? null : joined;
    }

    /** "11 Nov, 09:43", like the widgets. Dates arrive as seconds since 1970. */
    static String date(Object epochSeconds) {
        if (!(epochSeconds instanceof Number number) || number.longValue() <= 0) return "-";
        return SHORT_DATE_TIME.format(Instant.ofEpochSecond(number.longValue()).atZone(ZoneId.systemDefault()));
    }

    /** More new devices than this become one problem instead of one each, so a first scan does not flood the log. */
    static final int NEW_DEVICES_LISTED = 5;

    static List<Found> networkDeviceProblems(Object data) {
        List<Map<String, Object>> devices = rows(data).toList();
        List<Found> found = new ArrayList<>();
        devices.stream().filter(device -> Boolean.TRUE.equals(device.get("alertDown")) && !Boolean.TRUE.equals(device.get("online")))
                .forEach(device -> found.add(new Found("bad", deviceName(device) + " is offline", text(device, "ip"), "device/" + text(device, "mac"))));
        List<Map<String, Object>> fresh = devices.stream().filter(device -> Boolean.TRUE.equals(device.get("isNew"))).toList();
        if (fresh.size() > NEW_DEVICES_LISTED) {
            found.add(new Found("warning", fresh.size() + " new devices on the network", "Mark the ones you know as known in NetAlertX or on the dashboard"));
        } else {
            fresh.forEach(device -> found.add(new Found("warning", "New device on the network: " + deviceName(device),
                    String.join(", ", java.util.stream.Stream.of(text(device, "ip"), text(device, "mac")).filter(Objects::nonNull).toList()),
                    "new-device/" + text(device, "mac"))));
        }
        return found;
    }

    private static String deviceName(Map<String, Object> device) {
        for (String key : List.of("name", "vendor", "ip", "mac")) {
            if (text(device, key) != null && !text(device, key).isBlank()) return text(device, key);
        }
        return "Unknown device";
    }

    /** For services that give times in milliseconds. */
    static Object millisToSeconds(Object epochMillis) {
        return epochMillis instanceof Number number ? number.longValue() / 1000 : null;
    }
}
