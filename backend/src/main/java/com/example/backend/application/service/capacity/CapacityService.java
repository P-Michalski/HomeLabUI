package com.example.backend.application.service.capacity;

import com.example.backend.application.dto.capacity.CapacityDtos.CapacityReport;
import com.example.backend.application.dto.capacity.CapacityDtos.Resource;
import com.example.backend.application.dto.problems.ProblemDtos.CheckedSource;
import com.example.backend.application.dto.problems.ProblemDtos.Report;
import com.example.backend.application.dto.problems.ProblemDtos.SyncRequest;
import com.example.backend.application.service.ProblemLogService;
import com.example.backend.application.service.capacity.CapacitySources.Reading;
import com.example.backend.application.service.capacity.CapacitySources.Source;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.live.WidgetDataFetcher;
import com.example.backend.domain.capacity.CapacitySample;
import com.example.backend.domain.capacity.CapacitySampleRepository;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;

/**
 * Records how full every storage is every half hour, forecasts when each will be full, and puts storage that fills
 * up within two weeks into the problem log (source CAPACITY), so notifications and automations see it too.
 */
@Slf4j
@Service
public class CapacityService {
    public static final String SOURCE = "CAPACITY";
    static final Duration RETENTION = Duration.ofDays(90);
    static final Duration CHART = Duration.ofDays(30);
    static final int CHART_POINTS = 120;
    static final double WARN_DAYS = 14;
    static final double BAD_DAYS = 3;

    private final IntegrationRepository integrations;
    private final CapacitySampleRepository samples;
    private final WidgetDataFetcher fetcher;
    private final JsonMapper jsonMapper;
    private final IntegrationSecurityService securityService;
    private final UserRepository users;
    private final ProblemLogService problemLog;
    private final TransactionTemplate readOnly;
    private final Clock clock;

    @Autowired
    public CapacityService(IntegrationRepository integrations, CapacitySampleRepository samples, WidgetDataFetcher fetcher, JsonMapper jsonMapper,
                           IntegrationSecurityService securityService, UserRepository users, ProblemLogService problemLog,
                           PlatformTransactionManager transactions) {
        this(integrations, samples, fetcher, jsonMapper, securityService, users, problemLog, readOnly(transactions), Clock.systemUTC());
    }

    CapacityService(IntegrationRepository integrations, CapacitySampleRepository samples, WidgetDataFetcher fetcher, JsonMapper jsonMapper,
                    IntegrationSecurityService securityService, UserRepository users, ProblemLogService problemLog, TransactionTemplate readOnly,
                    Clock clock) {
        this.integrations = integrations;
        this.samples = samples;
        this.fetcher = fetcher;
        this.jsonMapper = jsonMapper;
        this.securityService = securityService;
        this.users = users;
        this.problemLog = problemLog;
        this.readOnly = readOnly;
        this.clock = clock;
    }

    private static TransactionTemplate readOnly(PlatformTransactionManager transactions) {
        TransactionTemplate template = new TransactionTemplate(transactions);
        template.setReadOnly(true);
        return template;
    }

    @Scheduled(initialDelayString = "${homelab.capacity.initial-delay:PT1M}", fixedDelayString = "${homelab.capacity.interval:PT30M}")
    public void scheduledRound() {
        record();
        updateProblems();
    }

    @Scheduled(cron = "0 40 3 * * *")
    public void removeOldSamples() {
        samples.deleteRecordedBefore(clock.instant().minus(RETENTION));
    }

    /** One sample per storage of every active integration that has one. A service that cannot be read gets a gap. */
    public void record() {
        Instant now = clock.instant();
        List<CapacitySample> taken = new ArrayList<>();
        for (Integration integration : integrations.findAllByIsActiveTrue()) {
            for (Source source : CapacitySources.of(integration.getType())) {
                WidgetDataFetcher.Result result = fetcher.result(widget(integration, source), Duration.ofMinutes(5));
                if (result.error() != null) {
                    log.debug("No capacity sample from {}: {}", integration.getId(), result.error().getMessage());
                    continue;
                }
                for (Reading reading : source.read().apply(jsonMapper.convertValue(result.data(), Object.class))) {
                    taken.add(CapacitySample.builder().integrationId(integration.getId()).resource(reading.key()).used(reading.used())
                            .total(reading.total()).recordedAt(now).build());
                }
            }
        }
        samples.saveAll(taken);
    }

    /** The PBS estimates are not stored; they are read again (from the widget cache) when the page asks. */
    private Map<String, Long> serviceEstimates(Collection<Integration> integrations) {
        Map<String, Long> estimates = new HashMap<>();
        for (Integration integration : integrations) {
            for (Source source : CapacitySources.of(integration.getType())) {
                WidgetDataFetcher.Result result = fetcher.result(widget(integration, source), Duration.ofMinutes(30));
                if (result.error() != null) continue;
                for (Reading reading : source.read().apply(jsonMapper.convertValue(result.data(), Object.class))) {
                    if (reading.serviceEstimate() != null) estimates.put(integration.getId() + "|" + reading.key(), reading.serviceEstimate());
                }
            }
        }
        return estimates;
    }

    private static DashboardWidget widget(Integration integration, Source source) {
        return DashboardWidget.builder().integration(integration).type(source.widget()).settings(Map.of()).build();
    }

    public CapacityReport report(User user) {
        List<Integration> allowed = securityService.getAllowedIntegrationsForUser(user).stream()
                .filter(integration -> CapacitySources.types().contains(integration.getType())).toList();
        return new CapacityReport(clock.instant(), resources(allowed, serviceEstimates(allowed)));
    }

    List<Resource> resources(List<Integration> allowed, Map<String, Long> estimates) {
        if (allowed.isEmpty()) return List.of();
        Map<UUID, Integration> byId = allowed.stream().collect(Collectors.toMap(Integration::getId, integration -> integration));
        Instant now = clock.instant();
        Map<String, List<CapacitySample>> byResource = samples.findByIntegrationIdInAndRecordedAtAfterOrderByRecordedAt(byId.keySet(), now.minus(CHART))
                .stream().collect(Collectors.groupingBy(sample -> sample.getIntegrationId() + "|" + sample.getResource(), LinkedHashMap::new, Collectors.toList()));
        List<Resource> resources = new ArrayList<>();
        for (Map.Entry<String, List<CapacitySample>> entry : byResource.entrySet()) {
            List<CapacitySample> history = entry.getValue();
            CapacitySample last = history.get(history.size() - 1);
            Integration integration = byId.get(last.getIntegrationId());
            CapacityForecast.Result forecast = CapacityForecast.forecast(history.stream()
                    .map(sample -> new CapacityForecast.Point(sample.getRecordedAt(), sample.getUsed(), sample.getTotal())).toList(), now);
            double percent = last.getTotal() > 0 ? 100 * last.getUsed() / last.getTotal() : 0;
            Long estimate = estimates.get(entry.getKey());
            Instant fullAt = forecast.daysToFull() == null ? null : now.plusSeconds((long) (forecast.daysToFull() * 86_400));
            int step = Math.max(1, history.size() / CHART_POINTS);
            List<CapacitySample> chart = new ArrayList<>();
            for (int i = 0; i < history.size(); i += step) chart.add(history.get(i));
            if (chart.get(chart.size() - 1) != last) chart.add(last);
            resources.add(new Resource(integration.getId(), integration.getName(), integration.getType().name(), last.getResource(),
                    label(last.getResource()), kind(last.getResource()), last.getUsed(), last.getTotal(), percent, forecast.trend(), forecast.perDay(),
                    forecast.daysToFull(), fullAt, estimate == null ? null : Instant.ofEpochSecond(estimate), status(percent, forecast.daysToFull()),
                    last.getRecordedAt(), chart.stream().map(sample -> sample.getRecordedAt().getEpochSecond()).toList(),
                    chart.stream().map(sample -> sample.getTotal() > 0 ? 100 * sample.getUsed() / sample.getTotal() : 0).toList()));
        }
        resources = withoutDuplicates(resources);
        // What fills up first comes first; storage without a date by how full it is.
        resources.sort(Comparator.comparing((Resource resource) -> resource.daysToFull() == null ? Double.MAX_VALUE : resource.daysToFull())
                .thenComparing(Comparator.comparingDouble(Resource::percent).reversed()));
        return resources;
    }

    /**
     * Two integrations of the same Proxmox cluster (one per node, for failover) report the same storage. It is shown
     * once, naming both integrations: same type, same storage, same numbers in the same sample round.
     */
    static List<Resource> withoutDuplicates(List<Resource> resources) {
        Map<String, Resource> unique = new LinkedHashMap<>();
        for (Resource resource : resources) {
            String key = resource.integrationType() + "|" + resource.key() + "|" + resource.used() + "|" + resource.total() + "|" + resource.lastSample();
            Resource seen = unique.get(key);
            if (seen == null) {
                unique.put(key, resource);
            } else {
                unique.put(key, new Resource(seen.integrationId(), seen.integrationName() + ", " + resource.integrationName(), seen.integrationType(),
                        seen.key(), seen.label(), seen.kind(), seen.used(), seen.total(), seen.percent(), seen.trend(), seen.perDay(), seen.daysToFull(),
                        seen.fullAt(), seen.serviceEstimate(), seen.status(), seen.lastSample(), seen.times(), seen.percents()));
            }
        }
        return new ArrayList<>(unique.values());
    }

    static String status(double percent, Double daysToFull) {
        if (percent >= 95 || (daysToFull != null && daysToFull <= BAD_DAYS)) return "BAD";
        if (percent >= 85 || (daysToFull != null && daysToFull <= WARN_DAYS)) return "WARNING";
        return "OK";
    }

    /** The label shown for a storage, from its key ("storage/olgierd/local-zfs" is "olgierd / local-zfs"). */
    static String label(String key) {
        String[] parts = key.split("/", 3);
        return switch (parts[0]) {
            case "storage" -> parts.length == 3 ? ("shared".equals(parts[1]) ? parts[2] : parts[1] + " / " + parts[2]) : key;
            case "pool", "datastore" -> parts.length > 1 ? key.substring(parts[0].length() + 1) : key;
            case "disk" -> "Library disk";
            default -> key;
        };
    }

    static String kind(String key) {
        return switch (key.split("/", 2)[0]) {
            case "storage" -> "STORAGE";
            case "pool" -> "POOL";
            case "datastore" -> "DATASTORE";
            default -> "DISK";
        };
    }

    /**
     * Puts storage that fills up within two weeks into each user's problem log, and closes those that no longer do.
     * Only the CAPACITY source of integrations with samples is touched; every other problem stays as the watcher left it.
     */
    public void updateProblems() {
        for (User user : users.findAll()) {
            if (!user.isEnabled()) continue;
            try {
                List<Integration> allowed = readOnly.execute(status -> securityService.getAllowedIntegrationsForUser(user));
                List<Resource> resources = resources(allowed.stream().filter(integration -> CapacitySources.types().contains(integration.getType())).toList(), Map.of());
                problemLog.sync(user.getId(), syncRequest(resources, allowed.stream().map(Integration::getId).toList()));
            } catch (RuntimeException e) {
                log.warn("Could not update the capacity problems of user {}: {}", user.getId(), e.getMessage());
            }
        }
    }

    static SyncRequest syncRequest(List<Resource> resources, List<UUID> known) {
        List<Report> reports = resources.stream().filter(resource -> resource.daysToFull() != null && resource.daysToFull() <= WARN_DAYS)
                .map(resource -> new Report(resource.integrationId() + "|" + SOURCE + "|" + resource.key(), resource.integrationId(),
                        resource.integrationName(), SOURCE, resource.daysToFull() <= BAD_DAYS ? "bad" : "warning",
                        resource.label() + " will be full in about " + Math.max(1, Math.round(resource.daysToFull())) + " days",
                        Math.round(resource.percent()) + "% used"))
                .toList();
        List<CheckedSource> checked = resources.stream().map(resource -> new CheckedSource(resource.integrationId(), SOURCE)).distinct().toList();
        return new SyncRequest(reports, checked, known);
    }
}
