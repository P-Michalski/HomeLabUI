package com.example.backend.application.service.updates;

import com.example.backend.application.dto.updates.UpdateDtos.UpdateReport;
import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.integrations.IntegrationSecurityService;
import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.live.WidgetDataFetcher;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.user.User;
import com.example.backend.infrastructure.exception.AccessDeniedException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class UpdateCenterServiceTest {
    private final IntegrationSecurityService security = mock(IntegrationSecurityService.class);
    private final WidgetDataFetcher fetcher = mock(WidgetDataFetcher.class);
    private final AuditService audit = mock(AuditService.class);
    private final IntegrationAdapter adapter = mock(IntegrationAdapter.class);
    private final User user = User.builder().id(UUID.randomUUID()).build();
    private final Integration ha = Integration.builder().id(UUID.randomUUID()).name("Home Assistant").type(IntegrationType.HOME_ASSISTANT).url("http://ha").build();
    private final Integration kuma = Integration.builder().id(UUID.randomUUID()).name("Kuma").type(IntegrationType.UPTIME_KUMA).url("http://kuma").build();
    private final List<Map<String, Object>> updates = List.of(
            Map.of("entityId", "update.home_assistant_core_update", "name", "Home Assistant Core", "installed", "2026.10.4", "latest", "2026.11.1", "installing", false));
    private UpdateCenterService service;

    @BeforeEach
    void setUp() {
        when(security.getAllowedIntegrationsForUser(user)).thenReturn(List.of(ha, kuma));
        when(fetcher.result(any(), any())).thenReturn(new WidgetDataFetcher.Result(updates, null, Instant.EPOCH, 1));
        when(fetcher.data(any(), any())).thenReturn(updates);
        when(fetcher.adapterFor(any())).thenReturn(adapter);
        service = new UpdateCenterService(security, fetcher, JsonMapper.builder().build(), audit);
    }

    @Test
    void reportsOnlyIntegrationsThatHaveUpdateSources() {
        UpdateReport report = service.report(user, false);

        assertThat(report.integrations()).singleElement().satisfies(integration -> {
            assertThat(integration.name()).isEqualTo("Home Assistant");
            assertThat(integration.canInstall()).isTrue();
            assertThat(integration.updates()).singleElement().satisfies(update -> assertThat(update.installable()).isTrue());
        });
        assertThat(report.total()).isEqualTo(1);
        assertThat(report.installable()).isEqualTo(1);
    }

    @Test
    void installsThroughTheAdapterAndWritesItDown() {
        service.install(user, ha.getId(), "entity/update.home_assistant_core_update");

        verify(adapter).executeAction(any(), eq(ha), eq("install-update"), eq(Map.of("entityId", "update.home_assistant_core_update")));
        verify(audit).recordFor(eq(user), eq(AuditAction.UPDATE_INSTALLED), eq(true), eq("Home Assistant"), contains("2026.11.1"));
        verify(fetcher).forgetIntegration(ha.getId());
    }

    @Test
    void refusesKeysThatAreNotPendingAndUsersWithoutTheExecuteRight() {
        assertThatThrownBy(() -> service.install(user, ha.getId(), "entity/update.something_else")).hasMessageContaining("not pending");

        doThrow(new AccessDeniedException("no")).when(security).verifyCanExecute(user, ha.getId());
        assertThatThrownBy(() -> service.install(user, ha.getId(), "entity/update.home_assistant_core_update")).isInstanceOf(AccessDeniedException.class);
        verify(adapter, never()).executeAction(any(), any(), any(), any());
        assertThat(service.report(user, false).integrations().get(0).canInstall()).isFalse();
    }
}
