package com.example.backend.application.service.live;

import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import com.example.backend.domain.integrations.widget.WidgetType;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class WidgetDataFetcherTest {
    private final AtomicInteger calls = new AtomicInteger();
    private volatile CountDownLatch slow;
    private volatile RuntimeException failure;
    private Instant now = Instant.parse("2026-11-14T10:00:00Z");

    private final IntegrationAdapter adapter = new IntegrationAdapter() {
        @Override
        public IntegrationType getSupportedType() {
            return IntegrationType.PIHOLE;
        }

        @Override
        public Object getWidgetData(DashboardWidget widget, Integration integration) {
            int call = calls.incrementAndGet();
            try {
                if (slow != null) slow.await(2, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            if (failure != null) throw failure;
            return Map.of("call", call);
        }

        @Override
        public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        }

        @Override
        public void testConnection(Integration integration) {
        }

        @Override
        public List<WidgetOptionDto> getWidgetOptions(DashboardWidget widget, Integration integration) {
            return List.of();
        }
    };

    private final WidgetDataFetcher fetcher = new WidgetDataFetcher(List.of(adapter), null, new Clock() {
        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    });

    private static final Integration PIHOLE = Integration.builder().id(UUID.randomUUID()).type(IntegrationType.PIHOLE).build();

    private static DashboardWidget widget(UUID owner, Map<String, Object> settings) {
        return DashboardWidget.builder().id(UUID.randomUUID()).userId(owner).integration(PIHOLE).type(WidgetType.PIHOLE_OVERVIEW).settings(settings).build();
    }

    @Test
    void widgetsShowingTheSameThingShareOneAnswer() {
        DashboardWidget mine = widget(UUID.randomUUID(), Map.of());
        DashboardWidget theirs = widget(UUID.randomUUID(), Map.of());

        Object first = fetcher.data(mine, Duration.ofSeconds(10));
        Object second = fetcher.data(theirs, Duration.ofSeconds(10));

        assertSame(first, second);
        assertEquals(1, calls.get());
        assertEquals(1L, fetcher.counters().get("cacheHits"));
    }

    @Test
    void differentSettingsAreDifferentSources() {
        fetcher.data(widget(UUID.randomUUID(), Map.of("period", "1h")), Duration.ofSeconds(10));
        fetcher.data(widget(UUID.randomUUID(), Map.of("period", "24h")), Duration.ofSeconds(10));

        assertEquals(2, calls.get());
    }

    @Test
    void oldAnswersAndFreshRequestsAskTheServiceAgain() {
        DashboardWidget widget = widget(UUID.randomUUID(), Map.of());
        fetcher.data(widget, Duration.ofSeconds(10));

        now = now.plusSeconds(11);
        fetcher.data(widget, Duration.ofSeconds(10));
        fetcher.data(widget, Duration.ZERO);

        assertEquals(3, calls.get());
    }

    @Test
    void requestsArrivingTogetherWaitForOneCall() throws Exception {
        slow = new CountDownLatch(1);
        ExecutorService pool = Executors.newFixedThreadPool(6);
        List<Future<Object>> answers = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            answers.add(pool.submit(() -> fetcher.data(widget(UUID.randomUUID(), Map.of()), Duration.ofSeconds(10))));
        }
        Thread.sleep(200);
        slow.countDown();
        for (Future<Object> answer : answers) {
            assertEquals(Map.of("call", 1), answer.get(3, TimeUnit.SECONDS));
        }
        pool.shutdown();

        assertEquals(1, calls.get());
    }

    @Test
    void errorsAreSharedTooAndThrownToEachCaller() {
        failure = new IntegrationCallException("Cannot reach Pi-hole.", IntegrationCallException.Reason.UNREACHABLE);
        DashboardWidget widget = widget(UUID.randomUUID(), Map.of());

        assertThrows(IntegrationCallException.class, () -> fetcher.data(widget, Duration.ofSeconds(10)));
        WidgetDataFetcher.Result result = fetcher.result(widget(UUID.randomUUID(), Map.of()), Duration.ofSeconds(10));

        assertSame(failure, result.error());
        assertEquals(1, calls.get());
    }

    @Test
    void anActionMakesTheIntegrationFetchAgain() {
        DashboardWidget widget = widget(UUID.randomUUID(), Map.of());
        WidgetDataFetcher.Result before = fetcher.result(widget, Duration.ofSeconds(10));

        fetcher.forgetIntegration(PIHOLE.getId());
        WidgetDataFetcher.Result after = fetcher.result(widget, Duration.ofSeconds(10));

        assertEquals(2, calls.get());
        assertNotEquals(before.hash(), after.hash());
        assertTrue(fetcher.fetchedAt(WidgetDataFetcher.SourceKey.of(widget)).isPresent());
    }

    @Test
    void unusedSourcesAreForgotten() {
        fetcher.data(widget(UUID.randomUUID(), Map.of()), Duration.ofSeconds(10));
        now = now.plus(Duration.ofMinutes(11));

        fetcher.forgetUnused();

        assertEquals(0L, fetcher.counters().get("cachedSources"));
    }
}
