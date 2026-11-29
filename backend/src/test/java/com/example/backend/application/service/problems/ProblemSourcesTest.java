package com.example.backend.application.service.problems;

import com.example.backend.domain.integrations.integration.IntegrationType;
import org.junit.jupiter.api.Test;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

class ProblemSourcesTest {

    private static List<ProblemSources.Found> read(IntegrationType type, int source, Object data) {
        return ProblemSources.of(type).get(source).read().apply(data);
    }

    @Test
    void readsOnlyActiveAlertmanagerAlerts() {
        List<ProblemSources.Found> found = read(IntegrationType.ALERTMANAGER, 0, List.of(
                Map.of("name", "InstanceDown", "state", "active", "severity", "critical", "instance", "10.0.0.1:9100"),
                Map.of("name", "DiskFull", "state", "active", "severity", "warning"),
                Map.of("name", "Quiet", "state", "suppressed", "severity", "critical")));
        assertEquals(2, found.size());
        assertEquals(new ProblemSources.Found("bad", "InstanceDown", "10.0.0.1:9100 · -"), found.get(0));
        assertEquals("warning", found.get(1).severity());
        assertTrue(found.get(1).detail().startsWith("warning"));
    }

    @Test
    void readsPrometheusDownTargetsButNotUnknownOnes() {
        List<ProblemSources.Found> found = read(IntegrationType.PROMETHEUS, 1, List.of(
                Map.of("instance", "a:9100", "job", "node", "health", "up"),
                Map.of("instance", "b:9100", "job", "node", "health", "down"),
                Map.of("instance", "c:9100", "job", "node", "health", "unknown")));
        assertEquals(List.of(new ProblemSources.Found("bad", "b:9100", "node · down")), found);
    }

    @Test
    void readsTorrentProblemsFromTheItemList() {
        Map<String, Object> data = Map.of("total", 2, "items", List.of(
                Map.of("name", "Broken.iso", "group", "problem", "state", "missingFiles"),
                Map.of("name", "Fine.iso", "group", "seeding", "state", "uploading")));
        assertEquals(List.of(new ProblemSources.Found("bad", "Broken.iso", "missingFiles")), read(IntegrationType.QBITTORRENT, 0, data));
    }

    @Test
    void skipsDismissedAndInformationalTrueNasAlerts() {
        List<ProblemSources.Found> found = read(IntegrationType.TRUENAS, 0, List.of(
                Map.of("message", "Pool tank is DEGRADED", "level", "CRITICAL", "dismissed", false),
                Map.of("message", "Scrub finished", "level", "INFO", "dismissed", false),
                Map.of("message", "Old warning", "level", "WARNING", "dismissed", true)));
        assertEquals(List.of(new ProblemSources.Found("bad", "Pool tank is DEGRADED", "CRITICAL")), found);
    }

    @Test
    void namesN8nRunsOfDeletedWorkflows() {
        Map<String, Object> run = new HashMap<>(Map.of("status", "error", "mode", "trigger", "started", 0));
        run.put("workflow", null);
        assertEquals("Deleted workflow", read(IntegrationType.N8N, 0, List.of(run)).get(0).title());
    }

    @Test
    void toleratesUnexpectedData() {
        assertEquals(List.of(), read(IntegrationType.SYNCTHING, 0, null));
        assertEquals(List.of(), read(IntegrationType.SYNCTHING, 0, Map.of("message", "not a list")));
        assertEquals(List.of(), read(IntegrationType.TRANSMISSION, 0, List.of()));
        assertTrue(ProblemSources.of(IntegrationType.PIHOLE).isEmpty());
    }

    @Test
    void stableTitleIgnoresChangingNumbersLikeTheFrontend() {
        assertEquals(ProblemSources.stableTitle("Node memory at 86.4%"), ProblemSources.stableTitle("Node memory at 89.1%"));
        assertEquals("ZFS pool 'rpool' has errors: # read, # write", ProblemSources.stableTitle("ZFS pool 'rpool' has errors: 3 read, 2 write"));
    }

    @Test
    void formatsDatesLikeTheWidgets() {
        assertEquals("-", ProblemSources.date(null));
        assertTrue(ProblemSources.date(1_700_000_000L).matches("\\d{2} \\w{3,4}, \\d{2}:\\d{2}"));
    }

    @Test
    void stoppedAndUnhealthyPortainerContainersAreProblems() {
        List<ProblemSources.Found> found = read(IntegrationType.PORTAINER, 0, List.of(
                Map.of("name", "web", "environment", "local", "state", "running", "status", "Up 3 days"),
                Map.of("name", "db", "environment", "local", "state", "running", "status", "Up 3 days (unhealthy)", "health", "unhealthy"),
                Map.of("name", "nginx", "environment", "local", "state", "exited", "status", "Exited (0) 2 minutes ago"),
                Map.of("name", "worker", "environment", "local", "state", "exited", "status", "Exited (137) 5 seconds ago")));

        assertEquals(3, found.size());
        assertEquals(new ProblemSources.Found("bad", "db", "local · Up 3 days (unhealthy)"), found.get(0));
        assertEquals("warning", found.get(1).severity());
        assertEquals("bad", found.get(2).severity());
    }

    @Test
    void onlyTheNewestSpeedTestCounts() {
        assertEquals(List.of(new ProblemSources.Found("bad", "Speed test failed", "Orange")), read(IntegrationType.SPEEDTEST_TRACKER, 0, List.of(
                Map.of("id", 2, "status", "failed", "server", "Orange"),
                Map.of("id", 1, "status", "failed", "server", "Old"))));
        assertEquals("warning", read(IntegrationType.SPEEDTEST_TRACKER, 0, List.of(
                Map.of("id", 3, "status", "completed", "healthy", false, "downloadBits", 90_000_000, "uploadBits", 10_000_000))).get(0).severity());
        assertEquals(List.of(), read(IntegrationType.SPEEDTEST_TRACKER, 0, List.of(
                Map.of("id", 4, "status", "completed", "healthy", true), Map.of("id", 3, "status", "failed"))));
    }

    @Test
    void failingScrutinyDisksAreProblems() {
        List<ProblemSources.Found> found = read(IntegrationType.SCRUTINY, 0, List.of(
                Map.of("id", "a", "host", "eredin", "device", "sda", "model", "SanDisk", "status", 0),
                Map.of("id", "b", "host", "nas", "device", "sdb", "model", "WD Red", "status", 1)));

        assertEquals(List.of(new ProblemSources.Found("bad", "nas sdb (WD Red)", "Failed its SMART check")), found);
    }

    @Test
    void recentFailedBackupTasksFullDatastoresAndOldGroupsAreProblems() {
        long now = System.currentTimeMillis() / 1000;
        List<ProblemSources.Found> tasks = read(IntegrationType.PROXMOX_BACKUP_SERVER, 0, List.of(
                Map.of("type", "backup", "target", "lab:host/web", "status", "connection error", "started", now - 3600),
                Map.of("type", "verify", "target", "lab", "status", "WARNINGS: 1", "started", now - 3600),
                Map.of("type", "backup", "target", "lab:host/old", "status", "failed", "started", now - 3 * 86_400)));
        List<ProblemSources.Found> stores = read(IntegrationType.PROXMOX_BACKUP_SERVER, 1, List.of(
                Map.of("name", "lab", "total", 100, "used", 95),
                Map.of("name", "big", "total", 100, "used", 10)));
        List<ProblemSources.Found> groups = read(IntegrationType.PROXMOX_BACKUP_SERVER, 2, List.of(
                Map.of("datastore", "lab", "type", "host", "id", "old", "lastBackup", now - 8 * 86_400),
                Map.of("datastore", "lab", "type", "host", "id", "new", "lastBackup", now - 3600)));

        assertEquals(List.of(new ProblemSources.Found("bad", "backup lab:host/web", "connection error")), tasks);
        assertEquals(List.of(new ProblemSources.Found("warning", "Datastore lab is almost full", "95% used")), stores);
        assertEquals("No backup of host/old for a week", groups.get(0).title());
        assertEquals(1, groups.size());
    }

    @Test
    void upsOnBatteryOrWithAWornBatteryAreProblems() {
        List<ProblemSources.Found> found = read(IntegrationType.NUT, 0, List.of(
                Map.of("name", "labups", "status", List.of("OB", "DISCHRG"), "charge", 86.0, "runtime", 1560),
                Map.of("name", "rackups", "status", List.of("OL", "RB"), "model", "5E 850i"),
                Map.of("name", "lowups", "status", List.of("OB", "LB"), "charge", 9.0),
                Map.of("name", "fine", "status", List.of("OL", "CHRG"))));

        assertEquals(List.of(
                new ProblemSources.Found("warning", "labups is running on battery", "86% battery · 26 min left"),
                new ProblemSources.Found("warning", "rackups needs a new battery", "5E 850i"),
                new ProblemSources.Found("bad", "lowups is running on battery", "9% battery")), found);
    }

    @Test
    void lateAndDownHealthchecksAreProblems() {
        List<ProblemSources.Found> found = read(IntegrationType.HEALTHCHECKS, 0, List.of(
                Map.of("name", "Backup", "status", "down"),
                Map.of("name", "Scrub", "status", "grace"),
                Map.of("name", "Sync", "status", "up"),
                Map.of("name", "Old", "status", "paused")));

        assertEquals(List.of("bad", "warning"), found.stream().map(ProblemSources.Found::severity).toList());
        assertEquals(List.of("Backup is down", "Scrub is late"), found.stream().map(ProblemSources.Found::title).toList());
    }

    @Test
    void filesPaperlessCouldNotAddAreProblems() {
        List<ProblemSources.Found> found = read(IntegrationType.PAPERLESS, 0, List.of(
                Map.of("id", 6, "fileName", "scanner-error.pdf", "status", "FAILURE", "result", "InputFileError"),
                Map.of("id", 5, "fileName", "router.txt", "status", "SUCCESS", "result", "Success")));

        assertEquals(List.of(new ProblemSources.Found("bad", "Could not add scanner-error.pdf", "InputFileError")), found);
    }

    @Test
    void failedMediaRequestsAreProblems() {
        List<ProblemSources.Found> found = read(IntegrationType.JELLYSEERR, 0, List.of(
                Map.of("title", "Inception", "status", 4, "requestedBy", "family"),
                Map.of("title", "The Matrix", "status", 2, "requestedBy", "admin")));

        assertEquals(List.of(new ProblemSources.Found("bad", "Request for Inception failed", "Requested by family")), found);
    }

    @Test
    void dockerContainersThatFailedOrAreUnhealthyAreProblems() {
        List<ProblemSources.Found> found = read(IntegrationType.DOCKER, 0, List.of(
                Map.of("name", "worker", "state", "exited", "status", "Exited (137) 2 minutes ago", "project", "stack"),
                Map.of("name", "migrate", "state", "exited", "status", "Exited (0) 3 days ago"),
                Map.of("name", "db", "state", "running", "status", "Up 3 hours (unhealthy)", "health", "unhealthy"),
                Map.of("name", "web", "state", "running", "status", "Up 3 hours (healthy)", "health", "healthy")));

        assertEquals(List.of("worker", "db"), found.stream().map(ProblemSources.Found::title).toList());
        assertEquals(List.of("bad", "bad"), found.stream().map(ProblemSources.Found::severity).toList());
    }

    @Test
    void repeatedFailedSignInsAndSilentOutpostsAreProblems() {
        long now = java.time.Instant.now().getEpochSecond();
        List<Map<String, Object>> signIns = List.of(
                Map.of("user", "bob", "action", "login_failed", "time", now - 60),
                Map.of("user", "bob", "action", "login_failed", "time", now - 120),
                Map.of("user", "bob", "action", "login_failed", "time", now - 180),
                Map.of("user", "alice", "action", "login_failed", "time", now - 60),
                Map.of("user", "carol", "action", "login_failed", "time", now - 7200),
                Map.of("user", "alice", "action", "login", "time", now - 30));

        assertEquals(List.of(new ProblemSources.Found("warning", "3 failed sign-ins for bob", "In the last hour")), read(IntegrationType.AUTHENTIK, 0, signIns));
        assertEquals(List.of("Outpost LDAP is not connected"), read(IntegrationType.AUTHENTIK, 1, List.of(
                Map.of("name", "LDAP", "connected", false, "lastSeen", now - 3600),
                Map.of("name", "Embedded", "connected", true, "lastSeen", now))).stream().map(ProblemSources.Found::title).toList());
    }

    @Test
    void offlineUnifiDevicesAreProblems() {
        List<ProblemSources.Found> found = read(IntegrationType.UNIFI, 0, List.of(
                Map.of("name", "Office AP", "model", "U6-Lite", "state", 0),
                Map.of("name", "Core switch", "model", "USW-24", "state", 1),
                Map.of("name", "New AP", "model", "U7-Pro", "state", 2)));

        assertEquals(List.of(new ProblemSources.Found("bad", "Office AP is offline", "U6-Lite")), found);
    }

    @Test
    void readsFiringGrafanaRulesByTheirSeverityAndFailingDatasources() {
        List<ProblemSources.Found> alerts = read(IntegrationType.GRAFANA, 0, List.of(
                Map.of("name", "UPS on battery", "state", "firing", "severity", "critical", "folder", "Power"),
                Map.of("name", "Lab test alert", "state", "firing", "severity", "warning", "summary", "Always fires"),
                Map.of("name", "Broken query", "state", "error", "folder", "Lab"),
                Map.of("name", "Quiet", "state", "pending", "folder", "Lab")));
        assertEquals(List.of(new ProblemSources.Found("bad", "UPS on battery", "Power"),
                new ProblemSources.Found("warning", "Lab test alert", "Always fires"),
                new ProblemSources.Found("warning", "Alert rule Broken query cannot be evaluated", "Lab")), alerts);

        Map<String, Object> broken = new HashMap<>(Map.of("name", "Old Loki", "healthy", false, "message", "connection refused"));
        Map<String, Object> unknown = new HashMap<>(Map.of("name", "TestData"));
        unknown.put("healthy", null);
        assertEquals(List.of(new ProblemSources.Found("warning", "Datasource Old Loki is not working", "connection refused")),
                read(IntegrationType.GRAFANA, 1, List.of(broken, unknown, Map.of("name", "Prometheus", "healthy", true))));
    }

    @Test
    void listsActiveVaultwardenAccountsWithoutTwoStepLogin() {
        List<ProblemSources.Found> found = read(IntegrationType.VAULTWARDEN, 0, List.of(
                Map.of("email", "alice@lab.test", "status", "ACTIVE", "twoStep", true),
                Map.of("email", "bob@lab.test", "status", "ACTIVE", "twoStep", false),
                Map.of("email", "eve@lab.test", "status", "INVITED", "twoStep", false)));
        assertEquals(List.of(new ProblemSources.Found("warning", "1 account without two-step login", "bob@lab.test")), found);
        assertTrue(read(IntegrationType.VAULTWARDEN, 0, List.of(Map.of("email", "a@b", "status", "DISABLED", "twoStep", false))).isEmpty());
    }

    @Test
    void readsFrigateCamerasAndItsOwnWarnings() {
        Map<String, Object> poor = new HashMap<>(Map.of("name", "yard", "online", true, "quality", "poor", "reconnectsLastHour", 4));
        assertEquals(List.of(new ProblemSources.Found("bad", "Camera garage has no picture", "No frames from the camera"),
                        new ProblemSources.Found("warning", "Camera yard has a poor connection", "4 reconnects in the last hour")),
                read(IntegrationType.FRIGATE, 0, List.of(Map.of("name", "garage", "online", false, "quality", "unusable"), poor,
                        Map.of("name", "front_door", "online", true, "quality", "excellent"))));

        List<ProblemSources.Found> overview = read(IntegrationType.FRIGATE, 1, Map.of("inferenceMs", 240.4, "shmTooSmall", true, "recordingsUsedPercent", 93.5));
        assertEquals(List.of("Frigate detector is slow", "Frigate needs more shared memory", "Frigate storage is almost full"),
                overview.stream().map(ProblemSources.Found::title).toList());
        assertTrue(read(IntegrationType.FRIGATE, 1, Map.of("inferenceMs", 19.6, "shmTooSmall", false, "recordingsUsedPercent", 27.8)).isEmpty());
    }

    @Test
    void readsOfflineMqttDevices() {
        assertEquals(List.of(new ProblemSources.Found("warning", "zigbee2mqtt/kitchen_plug is offline", "zigbee2mqtt/kitchen_plug/availability")),
                read(IntegrationType.MQTT, 0, List.of(
                        Map.of("name", "zigbee2mqtt/kitchen_plug", "topic", "zigbee2mqtt/kitchen_plug/availability", "online", false),
                        Map.of("name", "frigate", "topic", "frigate/available", "online", true))));
    }

    @Test
    void readsTailnetKeysTaggedServersAndApprovals() {
        long now = java.time.Instant.now().getEpochSecond();
        Map<String, Object> phone = new HashMap<>(Map.of("name", "family-phone", "online", false, "tags", List.of()));
        phone.put("expires", now + 3 * 24 * 3600);
        Map<String, Object> laptop = new HashMap<>(Map.of("name", "old-laptop", "online", false, "tags", List.of(), "expires", now - 60));
        Map<String, Object> nas = new HashMap<>(Map.of("name", "lab-nas", "online", false, "tags", List.of("tag:server")));
        nas.put("expires", null);
        Map<String, Object> pixel = new HashMap<>(Map.of("name", "pixel", "online", true, "tags", List.of(), "authorized", false));

        List<String> titles = read(IntegrationType.HEADSCALE, 0, List.of(phone, laptop, nas, pixel)).stream().map(ProblemSources.Found::title).toList();

        // An offline phone without tags is not a problem by itself.
        assertEquals(List.of("Key of family-phone expires soon", "Key of old-laptop has expired", "lab-nas is offline", "pixel waits for approval"), titles);
        assertEquals("bad", read(IntegrationType.TAILSCALE, 0, List.of(laptop)).get(0).severity());
    }

    @Test
    void readsExpiredWireGuardClientsThatAreStillOn() {
        List<ProblemSources.Found> found = read(IntegrationType.WG_EASY, 0, List.of(
                Map.of("name", "old-router", "enabled", true, "expired", true, "expires", 1793491200L),
                Map.of("name", "guest-tablet", "enabled", false, "expired", true, "expires", 1793491200L),
                Map.of("name", "alice-phone", "enabled", true, "expired", false)));
        assertEquals(1, found.size());
        assertEquals("WireGuard client old-router has expired", found.get(0).title());
    }

    @Test
    void readsBackrestPlansThatFailedOrWarned() {
        List<ProblemSources.Found> found = read(IntegrationType.BACKREST, 0, List.of(
                Map.of("id", "photos", "status", "ERROR", "lastBackupAt", 1_795_460_000_000L),
                Map.of("id", "docs", "status", "WARNING", "lastBackupAt", 1_795_460_000_000L),
                Map.of("id", "configs", "status", "SUCCESS")));
        assertEquals(List.of("bad", "warning"), found.stream().map(ProblemSources.Found::severity).toList());
        assertEquals("Backup photos failed", found.get(0).title());
    }

    @Test
    void readsBeszelMachinesDownAndFiringAlerts() {
        List<ProblemSources.Found> down = read(IntegrationType.BESZEL, 0, List.of(
                Map.of("name", "nas", "host", "192.168.1.5", "status", "down"), Map.of("name", "pi", "status", "up")));
        List<ProblemSources.Found> alerts = read(IntegrationType.BESZEL, 1, List.of(
                Map.of("system", "nas", "name", "Memory", "value", 60, "triggered", true), Map.of("system", "pi", "name", "CPU", "triggered", false)));
        assertEquals("nas is down", down.get(0).title());
        assertEquals(1, alerts.size());
        assertEquals("Memory alert on nas", alerts.get(0).title());
    }

    @Test
    void readsNetAlertXDevicesOfflineAndNewOnesAndGroupsManyNewOnes() {
        List<Map<String, Object>> devices = new ArrayList<>(List.of(
                Map.of("mac", "aa:aa:aa:aa:aa:01", "name", "nas", "ip", "192.168.1.5", "online", false, "alertDown", true, "isNew", false),
                Map.of("mac", "aa:aa:aa:aa:aa:02", "vendor", "CANON INC.", "ip", "192.168.1.6", "online", true, "alertDown", false, "isNew", true)));
        List<ProblemSources.Found> found = read(IntegrationType.NETALERTX, 0, devices);
        assertEquals("nas is offline", found.get(0).title());
        assertEquals("bad", found.get(0).severity());
        assertEquals("New device on the network: CANON INC.", found.get(1).title());
        assertEquals("192.168.1.6, aa:aa:aa:aa:aa:02", found.get(1).detail());
        // Two unnamed devices from one maker get the same title; the MAC keeps them apart in the problem log.
        assertEquals("new-device/aa:aa:aa:aa:aa:02", found.get(1).key());

        for (int i = 0; i < 6; i++) {
            devices.add(Map.of("mac", "bb:bb:bb:bb:bb:0" + i, "online", true, "alertDown", false, "isNew", true));
        }
        found = read(IntegrationType.NETALERTX, 0, devices);
        assertEquals(2, found.size());
        assertEquals("7 new devices on the network", found.get(1).title());
    }

    @Test
    void readsStoppedStacksOnlyWhenDockgeManagesThem() {
        List<ProblemSources.Found> found = read(IntegrationType.DOCKGE, 0, List.of(
                Map.of("name", "demo-redis", "status", "STOPPED", "managed", true),
                Map.of("name", "stack", "status", "STOPPED", "managed", false),
                Map.of("name", "whoami", "status", "RUNNING", "managed", true)));
        assertEquals(List.of(new ProblemSources.Found("warning", "Stack demo-redis is stopped", null)), found);
    }

    @Test
    void readsAntigravityTasksThatWaitForAnAnswerOrFailed() {
        Map<String, Object> failed = new HashMap<>();
        failed.put("id", "b");
        failed.put("title", "Update dependencies");
        failed.put("state", "FAILED");
        failed.put("error", "Budget too small");
        List<ProblemSources.Found> found = read(IntegrationType.ANTIGRAVITY, 0, List.of(
                Map.of("id", "a", "title", "Fix login", "state", "NEEDS_INPUT"),
                failed,
                Map.of("id", "c", "title", "Write docs", "state", "REVIEW"),
                Map.of("id", "d", "title", "Old failure", "state", "REJECTED")));
        assertEquals(List.of(
                new ProblemSources.Found("warning", "Antigravity task \"Fix login\" waits for an answer", null, "task/a"),
                new ProblemSources.Found("warning", "Antigravity task \"Update dependencies\" failed", "Budget too small", "task/b")), found);
    }

    @Test
    void readsBazarrHealthLostLinksAndPausedProviders() {
        Map<String, Object> overview = new HashMap<>();
        overview.put("health", List.of("Sonarr: unreachable"));
        overview.put("sonarr", "DOWN");
        overview.put("radarr", null);
        overview.put("throttledProviders", 2);
        List<ProblemSources.Found> found = read(IntegrationType.BAZARR, 0, overview);
        assertEquals(List.of("Sonarr: unreachable", "Bazarr lost its link to Sonarr", "Bazarr paused 2 subtitle providers"),
                found.stream().map(ProblemSources.Found::title).toList());

        overview.put("health", List.of());
        overview.put("sonarr", "LIVE");
        overview.put("throttledProviders", 0);
        assertTrue(read(IntegrationType.BAZARR, 0, overview).isEmpty());
    }

    @Test
    void readsHomeboxWarrantiesEndingSoonAndOverdueMaintenance() {
        List<ProblemSources.Found> warranties = read(IntegrationType.HOMEBOX, 0, List.of(
                Map.of("id", "2", "name", "olgierd", "expires", "2026-12-13", "status", "ENDING"),
                Map.of("id", "1", "name", "eredin", "expires", "2025-06-01", "status", "EXPIRED")));
        assertEquals(List.of(new ProblemSources.Found("warning", "Warranty of olgierd ends soon", "Ends 2026-12-13", "warranty/2")), warranties);

        List<ProblemSources.Found> maintenance = read(IntegrationType.HOMEBOX, 1, List.of(
                Map.of("id", "b", "item", "NAS", "name", "Clean the filters", "scheduled", "2026-11-01", "status", "OVERDUE"),
                Map.of("id", "a", "item", "UPS", "name", "Replace the battery", "scheduled", "2026-12-05", "status", "DUE")));
        assertEquals(List.of(new ProblemSources.Found("warning", "Clean the filters on NAS is overdue", "Due 2026-11-01", "maintenance/b")), maintenance);
    }
}
