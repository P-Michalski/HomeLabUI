package com.example.backend.application.service.integrations.healthchecks;

import com.example.backend.application.dto.integrations.healthchecks.HealthchecksDtos.Check;
import com.example.backend.application.dto.integrations.healthchecks.HealthchecksDtos.Overview;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** Answer shapes copied from Healthchecks 3.x (the self-hosted image in the test lab). */
class HealthchecksServiceTest {
    private static Map<String, Object> check(String name, String status, Map<String, Object> extra) {
        Map<String, Object> check = new HashMap<>(Map.of("name", name, "slug", name.toLowerCase(), "tags", "backup prod", "desc", "",
                "grace", 3600, "n_pings", 4, "status", status, "started", false, "timeout", 86400));
        check.put("last_ping", "2026-11-14T22:40:11+00:00");
        check.put("next_ping", null);
        check.putAll(extra);
        return check;
    }

    @Test
    void neverPassesOnTheUuidThatPingsTheCheck() {
        String uuid = "409a4f81-2570-4931-8389-9cbb19eb8346";
        List<Check> checks = HealthchecksService.toChecks(List.of(check("Nightly backup", "up", Map.of("uuid", uuid,
                "ping_url", "http://hc/ping/" + uuid, "schedule", "0 3 * * *", "tz", "Europe/Warsaw"))));

        Check check = checks.get(0);
        assertThat(check.toString()).doesNotContain(uuid).doesNotContain("409a4f81");
        assertThat(check.id()).hasSize(32).isEqualTo(HealthchecksService.idOf(Map.of("uuid", uuid)));
        assertThat(check.canControl()).isTrue();
        assertThat(check.schedule()).isEqualTo("0 3 * * *");
        assertThat(check.tags()).containsExactly("backup", "prod");
        assertThat(check.lastPing()).isEqualTo(java.time.OffsetDateTime.parse("2026-11-14T22:40:11+00:00").toEpochSecond());
        assertThat(check.description()).isNull();
    }

    @Test
    void aReadOnlyKeyGivesTheUniqueKeyAndNoControl() {
        Check check = HealthchecksService.toChecks(List.of(check("Scrub", "grace",
                Map.of("unique_key", "b389883ae33cb9fe2f15baf88b63e0ffb6beea02")))).get(0);

        assertThat(check.id()).isEqualTo("b389883ae33cb9fe2f15baf88b63e0ffb6beea02");
        assertThat(check.canControl()).isFalse();
    }

    @Test
    void listsProblemsFirstAndCountsEachState() {
        List<Check> checks = HealthchecksService.toChecks(List.of(
                check("A paused", "paused", Map.of("unique_key", "1".repeat(40))),
                check("B up", "up", Map.of("unique_key", "2".repeat(40), "started", true)),
                check("C new", "new", Map.of("unique_key", "3".repeat(40))),
                check("D down", "down", Map.of("unique_key", "4".repeat(40))),
                check("E late", "grace", Map.of("unique_key", "5".repeat(40)))));

        assertThat(checks).extracting(Check::name).containsExactly("D down", "E late", "C new", "B up", "A paused");
        assertThat(HealthchecksService.toOverview(checks)).isEqualTo(new Overview(5, 1, 1, 1, 1, 1, 1));
    }
}
