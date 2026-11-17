package com.example.backend.application.service.capacity;

import com.example.backend.application.dto.capacity.CapacityDtos.Resource;
import com.example.backend.application.dto.problems.ProblemDtos.SyncRequest;
import com.example.backend.application.service.capacity.CapacityForecast.Point;
import com.example.backend.application.service.capacity.CapacityForecast.Result;
import com.example.backend.application.service.capacity.CapacitySources.Reading;
import com.example.backend.domain.integrations.integration.IntegrationType;
import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

class CapacityTest {
    private static final Instant NOW = Instant.parse("2026-11-15T12:00:00Z");
    private static final double GB = 1e9;

    /** One sample every 6 hours for the given number of days, growing by perDay bytes a day. */
    private static List<Point> growing(int days, double start, double perDay, double total) {
        List<Point> points = new ArrayList<>();
        for (int hour = -days * 24; hour <= 0; hour += 6) {
            points.add(new Point(NOW.plus(Duration.ofHours(hour)), start + perDay * (days * 24 + hour) / 24.0, total));
        }
        return points;
    }

    @Test
    void aSteadilyGrowingStorageGetsADate() {
        // 100 GB disk, 60 GB used now, +2 GB a day: 20 days left.
        Result result = CapacityForecast.forecast(growing(10, 40 * GB, 2 * GB, 100 * GB), NOW);

        assertThat(result.trend()).isEqualTo("GROWING");
        assertThat(result.perDay()).isCloseTo(2 * GB, within(1e6));
        assertThat(result.daysToFull()).isCloseTo(20, within(0.01));
    }

    @Test
    void onlyTheLastTwoWeeksShapeTheTrend() {
        // Grew fast a month ago, flat since: steady, no date.
        List<Point> points = new ArrayList<>(growing(30, 10 * GB, 2 * GB, 100 * GB).subList(0, 40));
        Point last = points.get(points.size() - 1);
        for (int hour = -13 * 24; hour <= 0; hour += 6) points.add(new Point(NOW.plus(Duration.ofHours(hour)), last.used(), 100 * GB));

        assertThat(CapacityForecast.forecast(points, NOW).trend()).isEqualTo("STEADY");
        assertThat(CapacityForecast.forecast(points, NOW).daysToFull()).isNull();
    }

    @Test
    void waitsForEnoughSamplesAndSeesShrinking() {
        assertThat(CapacityForecast.forecast(growing(0, 10 * GB, GB, 100 * GB), NOW).trend()).isEqualTo("COLLECTING");
        assertThat(CapacityForecast.forecast(growing(5, 50 * GB, -3 * GB, 100 * GB), NOW).trend()).isEqualTo("SHRINKING");
    }

    @Test
    void readsProxmoxStorageTrueNasPoolsAndPbsDatastores() {
        List<Reading> storage = CapacitySources.of(IntegrationType.PROXMOX).get(0).read().apply(List.of(
                Map.of("name", "local-zfs", "node", "olgierd", "available", true, "used", 40, "total", 100),
                new HashMap<>(Map.of("name", "nfs-backups", "available", true, "used", 5, "total", 50)),
                Map.of("name", "broken", "node", "eredin", "available", false, "used", 0, "total", 0)));
        assertThat(storage).extracting(Reading::key).containsExactly("storage/olgierd/local-zfs", "storage/shared/nfs-backups");

        assertThat(CapacitySources.of(IntegrationType.TRUENAS).get(0).read().apply(List.of(Map.of("name", "tank", "size", 1000, "allocated", 600))))
                .singleElement().satisfies(pool -> assertThat(pool.used()).isEqualTo(600));
        assertThat(CapacitySources.of(IntegrationType.PROXMOX_BACKUP_SERVER).get(0).read().apply(List.of(
                Map.of("name", "lab", "total", 100, "used", 30, "estimatedFull", 1_800_000_000L))))
                .singleElement().satisfies(store -> assertThat(store.serviceEstimate()).isEqualTo(1_800_000_000L));
        assertThat(CapacityService.label("storage/olgierd/local-zfs")).isEqualTo("olgierd / local-zfs");
        assertThat(CapacityService.label("storage/shared/nfs-backups")).isEqualTo("nfs-backups");
    }

    @Test
    void storageFillingUpWithinTwoWeeksIsAProblemAndOnlyCapacityIsChecked() {
        UUID pbs = UUID.randomUUID();
        Resource soon = resource(pbs, "datastore/lab", 2.4, 91);
        Resource later = resource(pbs, "datastore/archive", 40.0, 30);
        Resource steady = resource(pbs, "datastore/old", null, 50);

        SyncRequest request = CapacityService.syncRequest(List.of(soon, later, steady), List.of(pbs));

        assertThat(request.problems()).singleElement().satisfies(report -> {
            assertThat(report.severity()).isEqualTo("bad");
            assertThat(report.title()).isEqualTo("lab will be full in about 2 days");
            assertThat(report.fingerprint()).isEqualTo(pbs + "|CAPACITY|datastore/lab");
        });
        assertThat(request.checked()).singleElement().satisfies(source -> assertThat(source.source()).isEqualTo("CAPACITY"));
        assertThat(CapacityService.status(96, null)).isEqualTo("BAD");
        assertThat(CapacityService.status(50, 10.0)).isEqualTo("WARNING");
        assertThat(CapacityService.status(50, 40.0)).isEqualTo("OK");
    }

    @Test
    void storageOfOneClusterSeenThroughTwoIntegrationsIsShownOnce() {
        Resource first = resource(UUID.randomUUID(), "storage/olgierd/local-zfs", null, 10);
        Resource second = new Resource(UUID.randomUUID(), "Proxmox Test-Cluster", first.integrationType(), first.key(), first.label(), first.kind(),
                first.used(), first.total(), first.percent(), first.trend(), first.perDay(), null, null, null, first.status(), first.lastSample(), List.of(), List.of());

        assertThat(CapacityService.withoutDuplicates(List.of(first, second))).singleElement()
                .satisfies(resource -> assertThat(resource.integrationName()).isEqualTo("PBS, Proxmox Test-Cluster"));
    }

    private static Resource resource(UUID integration, String key, Double daysToFull, double percent) {
        return new Resource(integration, "PBS", "PROXMOX_BACKUP_SERVER", key, CapacityService.label(key), "DATASTORE", percent, 100, percent,
                daysToFull == null ? "STEADY" : "GROWING", 1.0, daysToFull, null, null, CapacityService.status(percent, daysToFull), NOW, List.of(), List.of());
    }
}
