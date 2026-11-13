package com.example.backend.application.service.availability;

import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.problems.IntegrationWatcher;
import com.example.backend.domain.availability.AvailabilityHour;
import com.example.backend.domain.availability.AvailabilityHourRepository;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.user.User;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Uptime history: every background check of an integration (see IntegrationWatcher) is counted in its
 * hour, and the history is read back as uptime percentages and response times for a chosen range.
 * Hours are kept for homelab.uptime.retention (90 days by default).
 */
@Slf4j
@Service
public class UptimeService {
    /** A range of history and how it is split into bars. */
    public enum Range {
        DAY("24h", Duration.ofHours(1), 24),
        WEEK("7d", Duration.ofHours(6), 28),
        MONTH("30d", Duration.ofDays(1), 30),
        QUARTER("90d", Duration.ofDays(1), 90);

        final String code;
        final Duration bucket;
        final int buckets;

        Range(String code, Duration bucket, int buckets) {
            this.code = code;
            this.bucket = bucket;
            this.buckets = buckets;
        }

        public static Range of(String code) {
            return Arrays.stream(values()).filter(range -> range.code.equals(code)).findFirst().orElse(DAY);
        }
    }

    /** One bar: uptime and average response time, or nulls when the integration was not checked then. */
    public record Bar(Double uptime, Long responseMs, int checks, int failures, String reason) {
    }

    public record IntegrationUptime(UUID id, String name, String type, Boolean up, String reason, Instant lastCheck,
                                    Double uptime, Long responseMs, int checks, int failures, List<Bar> bars) {
    }

    public record UptimeReport(String range, long bucketSeconds, List<Long> times, List<IntegrationUptime> integrations) {
    }

    private record Latest(boolean up, String reason, Instant at) {
    }

    private final AvailabilityHourRepository repository;
    private final IntegrationSecurityService securityService;
    private final Clock clock;
    private final Map<UUID, Latest> latest = new ConcurrentHashMap<>();

    @Value("${homelab.uptime.retention:P90D}")
    private Duration retention = Duration.ofDays(90);

    @Autowired
    public UptimeService(AvailabilityHourRepository repository, IntegrationSecurityService securityService) {
        this(repository, securityService, Clock.systemUTC());
    }

    UptimeService(AvailabilityHourRepository repository, IntegrationSecurityService securityService, Clock clock) {
        this.repository = repository;
        this.securityService = securityService;
        this.clock = clock;
    }

    @Autowired
    void listenTo(IntegrationWatcher watcher) {
        watcher.addListener(this::record);
    }

    /** Counts one check in its hour. */
    void record(IntegrationWatcher.IntegrationCheck check) {
        UUID id = check.integration().getId();
        latest.put(id, new Latest(check.reachable(), check.reason(), check.checkedAt()));
        repository.record(id, check.checkedAt().truncatedTo(ChronoUnit.HOURS), check.reachable() ? 0 : 1,
                Math.max(0, check.responseMillis()), check.reachable() ? null : check.reason());
    }

    @Transactional(readOnly = true)
    public UptimeReport report(User user, String rangeCode) {
        Range range = Range.of(rangeCode);
        Instant end = clock.instant().truncatedTo(ChronoUnit.HOURS).plus(Duration.ofHours(1));
        Instant start = end.minus(range.bucket.multipliedBy(range.buckets));

        List<Integration> integrations = securityService.getAllowedIntegrationsForUser(user).stream()
                .sorted(Comparator.comparing(integration -> integration.getName().toLowerCase(Locale.ROOT)))
                .toList();
        Map<UUID, List<AvailabilityHour>> hours = new HashMap<>();
        if (!integrations.isEmpty()) {
            repository.findByIntegrationIdInAndHourGreaterThanEqualOrderByHour(integrations.stream().map(Integration::getId).toList(), start)
                    .forEach(hour -> hours.computeIfAbsent(hour.getIntegrationId(), id -> new ArrayList<>()).add(hour));
        }

        List<Long> times = new ArrayList<>();
        for (int i = 0; i < range.buckets; i++) {
            times.add(start.plus(range.bucket.multipliedBy(i)).getEpochSecond());
        }
        List<IntegrationUptime> result = integrations.stream()
                .map(integration -> summarize(integration, hours.getOrDefault(integration.getId(), List.of()), range, start))
                .toList();
        return new UptimeReport(range.code, range.bucket.getSeconds(), times, result);
    }

    private IntegrationUptime summarize(Integration integration, List<AvailabilityHour> hours, Range range, Instant start) {
        int[] checks = new int[range.buckets];
        int[] failures = new int[range.buckets];
        long[] millis = new long[range.buckets];
        String[] reasons = new String[range.buckets];
        for (AvailabilityHour hour : hours) {
            int index = (int) (Duration.between(start, hour.getHour()).toSeconds() / range.bucket.getSeconds());
            if (index < 0 || index >= range.buckets) continue;
            checks[index] += hour.getChecks();
            failures[index] += hour.getFailures();
            millis[index] += hour.getTotalResponseMs();
            if (hour.getLastReason() != null) reasons[index] = hour.getLastReason();
        }

        List<Bar> bars = new ArrayList<>();
        int allChecks = 0;
        int allFailures = 0;
        long allMillis = 0;
        for (int i = 0; i < range.buckets; i++) {
            bars.add(checks[i] == 0 ? new Bar(null, null, 0, 0, null)
                    : new Bar(percent(checks[i], failures[i]), millis[i] / checks[i], checks[i], failures[i], reasons[i]));
            allChecks += checks[i];
            allFailures += failures[i];
            allMillis += millis[i];
        }
        Latest now = latest.get(integration.getId());
        return new IntegrationUptime(integration.getId(), integration.getName(), integration.getType().name(),
                now == null ? null : now.up(), now == null ? null : now.reason(), now == null ? null : now.at(),
                allChecks == 0 ? null : percent(allChecks, allFailures), allChecks == 0 ? null : allMillis / allChecks,
                allChecks, allFailures, bars);
    }

    /** Uptime in percent, rounded to three decimals so 99.999 % does not show as 100 %. */
    static double percent(int checks, int failures) {
        return Math.floor((checks - failures) * 100_000.0 / checks) / 1000.0;
    }

    @Scheduled(cron = "0 40 3 * * *")
    public void removeOldHours() {
        int removed = repository.deleteBefore(clock.instant().minus(retention));
        log.debug("Removed {} old availability hours", removed);
    }
}
