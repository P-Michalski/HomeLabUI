package com.example.backend.application.service.problems;

import com.example.backend.application.dto.problems.ProblemDtos.Report;
import com.example.backend.application.dto.problems.ProblemDtos.SyncRequest;
import com.example.backend.application.service.ProblemLogService;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.ResourceAccessException;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class IntegrationWatcherTest {
    private final Integration kuma = integration("Uptime Kuma", IntegrationType.UPTIME_KUMA);
    private final Integration pihole = integration("Pi-hole", IntegrationType.PIHOLE);
    private final Integration prometheus = integration("Prometheus", IntegrationType.PROMETHEUS);
    private final User admin = User.builder().id(UUID.randomUUID()).username("admin").enabled(true).build();
    private final User viewer = User.builder().id(UUID.randomUUID()).username("viewer").enabled(true).build();

    private final ProblemLogService problemLog = mock(ProblemLogService.class);
    private final IntegrationAdapter kumaAdapter = adapter(IntegrationType.UPTIME_KUMA);
    private final IntegrationAdapter piholeAdapter = adapter(IntegrationType.PIHOLE);
    private final IntegrationAdapter prometheusAdapter = adapter(IntegrationType.PROMETHEUS);
    private IntegrationWatcher watcher;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        IntegrationRepository integrations = mock(IntegrationRepository.class);
        when(integrations.findAllByIsActiveTrue()).thenReturn(List.of(kuma, pihole, prometheus));
        UserRepository users = mock(UserRepository.class);
        when(users.findAll()).thenReturn(List.of(admin, viewer));
        IntegrationSecurityService security = mock(IntegrationSecurityService.class);
        when(security.getAllowedIntegrationsForUser(admin)).thenReturn(List.of(kuma, pihole, prometheus));
        when(security.getAllowedIntegrationsForUser(viewer)).thenReturn(List.of(pihole));
        TransactionTemplate transactions = mock(TransactionTemplate.class);
        when(transactions.execute(any())).thenAnswer(call -> ((TransactionCallback<Object>) call.getArgument(0)).doInTransaction(null));

        when(kumaAdapter.getWidgetData(any(), eq(kuma))).thenReturn(List.of(
                Map.of("name", "Website", "status", "UP"),
                Map.of("name", "Missing service", "status", "DOWN"),
                Map.of("name", "Backup", "status", "PENDING")));
        doThrow(new ResourceAccessException("connection refused")).when(piholeAdapter).testConnection(pihole);
        when(prometheusAdapter.getWidgetData(any(), eq(prometheus))).thenAnswer(call -> {
            throw new IntegrationCallException("The key was rejected.", IntegrationCallException.Reason.AUTH);
        });

        watcher = new IntegrationWatcher(integrations, users, security, problemLog,
                List.of(kumaAdapter, piholeAdapter, prometheusAdapter), JsonMapper.builder().build(), transactions, Clock.systemUTC());
    }

    @Test
    void reportsAlertsAndUnreachableIntegrationsToEveryUserWhoCanSeeThem() {
        watcher.checkAll();

        SyncRequest forAdmin = syncedFor(admin);
        Map<String, Report> reports = new HashMap<>();
        forAdmin.problems().forEach(report -> reports.put(report.fingerprint(), report));

        Report down = reports.get(kuma.getId() + "|UPTIME_KUMA_PROBLEMS|Missing service");
        assertEquals("bad", down.severity());
        assertEquals("DOWN", down.detail());
        assertEquals("warning", reports.get(kuma.getId() + "|UPTIME_KUMA_PROBLEMS|Backup").severity());
        assertFalse(reports.containsKey(kuma.getId() + "|UPTIME_KUMA_PROBLEMS|Website"));

        assertEquals("UNREACHABLE", reports.get(pihole.getId() + "|UNREACHABLE").title());
        assertEquals("AUTH", reports.get(prometheus.getId() + "|UNREACHABLE").title());
        assertEquals(3, forAdmin.knownIntegrations().size());
        assertTrue(forAdmin.checked().stream().anyMatch(source -> source.integrationId().equals(kuma.getId()) && source.source().equals("UNREACHABLE")));

        SyncRequest forViewer = syncedFor(viewer);
        assertEquals(List.of(pihole.getId()), forViewer.knownIntegrations());
        assertTrue(forViewer.problems().stream().allMatch(report -> report.integrationId().equals(pihole.getId())));
    }

    @Test
    void passesEachResultToListeners() {
        List<IntegrationWatcher.IntegrationCheck> seen = new ArrayList<>();
        watcher.addListener(seen::add);
        watcher.checkAll();

        assertEquals(3, seen.size());
        Map<IntegrationType, Boolean> reachable = new EnumMap<>(IntegrationType.class);
        seen.forEach(check -> reachable.put(check.integration().getType(), check.reachable()));
        assertTrue(reachable.get(IntegrationType.UPTIME_KUMA));
        assertFalse(reachable.get(IntegrationType.PIHOLE));
        assertFalse(reachable.get(IntegrationType.PROMETHEUS));
    }

    @Test
    void skipsDisabledUsers() {
        viewer.setEnabled(false);
        watcher.checkAll();
        verify(problemLog, never()).sync(eq(viewer.getId()), any());
    }

    @Test
    void namesTheReasonEvenWhenAnAdapterWrapsTheError() {
        assertEquals("UNREACHABLE", IntegrationWatcher.Failure.of(new IllegalStateException("Cannot reach Pi-hole.")).reason());
        assertEquals("UNREACHABLE", IntegrationWatcher.Failure.of(new IllegalStateException("x", new ResourceAccessException("refused"))).reason());
        assertEquals("AUTH", IntegrationWatcher.Failure.of(new IllegalStateException("Pi-hole rejected the password.")).reason());
        assertEquals("UNKNOWN", IntegrationWatcher.Failure.of(new IllegalStateException("Something odd")).reason());
    }

    private SyncRequest syncedFor(User user) {
        ArgumentCaptor<SyncRequest> request = ArgumentCaptor.forClass(SyncRequest.class);
        verify(problemLog).sync(eq(user.getId()), request.capture());
        return request.getValue();
    }

    private static Integration integration(String name, IntegrationType type) {
        Integration integration = new Integration();
        integration.setId(UUID.randomUUID());
        integration.setName(name);
        integration.setType(type);
        return integration;
    }

    private static IntegrationAdapter adapter(IntegrationType type) {
        IntegrationAdapter adapter = mock(IntegrationAdapter.class);
        when(adapter.getSupportedType()).thenReturn(type);
        return adapter;
    }
}
