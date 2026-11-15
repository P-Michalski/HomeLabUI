package com.example.backend.application.service.updates;

import com.example.backend.application.service.updates.UpdateSources.Found;
import com.example.backend.domain.integrations.integration.IntegrationType;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class UpdateSourcesTest {
    private static List<Found> read(IntegrationType type, int source, Object data) {
        return UpdateSources.of(type).get(source).read().apply(data);
    }

    @Test
    void containersWithANewImageAreUpdatesAndMajorOnesComeMarked() {
        List<Found> found = read(IntegrationType.WHATS_UP_DOCKER, 0, List.of(
                Map.of("name", "jellyfin", "image", "jellyfin/jellyfin", "current", "10.10.7", "available", "10.11.2", "updateAvailable", true, "updateKind", "minor"),
                Map.of("name", "postgres", "image", "postgres", "current", "16.4", "available", "17.0", "updateAvailable", true, "updateKind", "major"),
                Map.of("name", "redis", "current", "7.4", "updateAvailable", false)));

        assertThat(found).extracting(Found::key).containsExactly("container/jellyfin", "container/postgres");
        assertThat(found).extracting(Found::important).containsExactly(false, true);
        // Updating a container is the job of whoever deploys it; HomeLabUI only reports it.
        assertThat(found).allSatisfy(update -> assertThat(update.action()).isNull());
    }

    @Test
    void homeAssistantUpdatesInstallThroughTheirEntity() {
        List<Found> found = read(IntegrationType.HOME_ASSISTANT, 0, List.of(
                Map.of("entityId", "update.home_assistant_core_update", "name", "Home Assistant Core", "installed", "2026.10.4", "latest", "2026.11.1", "installing", false),
                Map.of("entityId", "update.zigbee2mqtt", "name", "Zigbee2MQTT", "installed", "2.1", "latest", "2.2", "installing", true),
                Map.of("entityId", "light.kitchen; rm", "name", "odd", "installed", "1", "latest", "2", "installing", false)));

        assertThat(found).hasSize(2);
        assertThat(found.get(0).action()).isEqualTo("install-update");
        assertThat(found.get(0).params()).isEqualTo(Map.of("entityId", "update.home_assistant_core_update"));
        // Anything that is not an update entity is never offered for installing.
        assertThat(found.get(1).action()).isNull();
    }

    @Test
    void adGuardInstallsOnlyWhereItCanUpdateItself() {
        Map<String, Object> docker = Map.of("currentVersion", "v0.107.62", "newVersion", "v0.107.63", "updateAvailable", true, "canAutoUpdate", false);
        Map<String, Object> binary = new HashMap<>(docker);
        binary.put("canAutoUpdate", true);

        assertThat(read(IntegrationType.ADGUARD_HOME, 0, docker).get(0).action()).isNull();
        assertThat(read(IntegrationType.ADGUARD_HOME, 0, binary).get(0).action()).isEqualTo("UPDATE_SYSTEM");
    }

    @Test
    void proxmoxReportsPackagesPerServer() {
        List<Found> found = read(IntegrationType.PROXMOX, 0, List.of(
                Map.of("node", "olgierd", "available", true, "total", 12, "proxmoxPackages", 3),
                Map.of("node", "eredin", "available", true, "total", 0, "proxmoxPackages", 0),
                Map.of("node", "dettlaff", "available", false, "total", 0, "proxmoxPackages", 0)));

        assertThat(found).singleElement().satisfies(update -> {
            assertThat(update.target()).isEqualTo("olgierd");
            assertThat(update.available()).isEqualTo("12 packages");
            assertThat(update.important()).isTrue();
        });
    }

    @Test
    void aProxmoxTokenThatCannotSeeUpdatesIsNotUpToDate() {
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> read(IntegrationType.PROXMOX, 0, List.of(
                Map.of("node", "olgierd", "available", false, "total", 0, "proxmoxPackages", 0))))
                .hasMessageContaining("Sys.Modify");
    }

    @Test
    void unifiUpgradesOnlyDevicesThatAreOnline() {
        List<Found> found = read(IntegrationType.UNIFI, 1, List.of(
                Map.of("mac", "aa:bb:cc:dd:ee:01", "name", "AP", "model", "U6-Lite", "version", "6.6.77", "upgradable", true, "state", 1),
                Map.of("mac", "aa:bb:cc:dd:ee:02", "name", "Switch", "version", "7.0.50", "upgradable", true, "state", 0),
                Map.of("mac", "aa:bb:cc:dd:ee:03", "name", "Gateway", "upgradable", false, "state", 1)));

        assertThat(found).extracting(Found::action).containsExactly("upgrade", null);
    }

    @Test
    void servicesThatOnlyFlagAnUpdateReportThemselves() {
        assertThat(read(IntegrationType.AUTHENTIK, 0, Map.of("version", "2026.8.5", "latestVersion", "2026.10.1", "outdated", true)))
                .singleElement().satisfies(update -> {
                    assertThat(update.key()).isEqualTo("self");
                    assertThat(update.available()).isEqualTo("2026.10.1");
                });
        assertThat(read(IntegrationType.PORTAINER, 0, Map.of("version", "2.27.0", "updateAvailable", false))).isEmpty();
        assertThat(read(IntegrationType.NEXTCLOUD, 0, Map.of("version", "31.0.4", "availableVersion", "32.0.0",
                "appUpdates", List.of(Map.of("name", "calendar", "version", "5.3.0"))))).extracting(Found::key).containsExactly("self", "app/calendar");
    }

    @Test
    void aNewMajorVersionIsImportant() {
        assertThat(UpdateSources.isMajor("v0.107.62", "v0.108.0")).isTrue();
        assertThat(UpdateSources.isMajor("2026.8.5", "2026.10.1")).isFalse();
        assertThat(UpdateSources.isMajor("16.4", "17.0")).isTrue();
        assertThat(UpdateSources.isMajor(null, "1.0")).isFalse();
    }
}
