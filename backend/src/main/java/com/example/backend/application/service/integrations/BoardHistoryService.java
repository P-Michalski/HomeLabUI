package com.example.backend.application.service.integrations;

import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.widget.*;
import com.example.backend.infrastructure.exception.ResourceNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.time.Clock;
import java.time.Duration;
import java.time.ZonedDateTime;
import java.util.*;

/**
 * Earlier states of dashboards. Before a dashboard changes, its state is saved, at most once per editing session
 * (ten minutes), so a session of moving widgets around is one step back. Each dashboard keeps its last
 * {@link #KEPT} versions. Going back saves the current state first, so it can be undone too.
 */
@Service
public class BoardHistoryService {
    static final Duration SESSION = Duration.ofMinutes(10);
    static final int KEPT = 30;

    /** One widget as a version keeps it. */
    public record SavedWidget(UUID integrationId, String type, int x, int y, int width, int height, Map<String, Object> settings) {
    }

    public record VersionInfo(UUID id, String name, String icon, String reason, int widgets, ZonedDateTime createdAt) {
    }

    /** How a restore went: widgets put back, and widgets left out because their integration is gone. */
    public record RestoreResult(int restored, int skipped) {
    }

    private final DashboardVersionRepository versions;
    private final DashboardRepository dashboards;
    private final DashboardWidgetRepository widgets;
    private final IntegrationRepository integrations;
    private final JsonMapper jsonMapper;
    private Clock clock = Clock.systemDefaultZone();

    public BoardHistoryService(DashboardVersionRepository versions, DashboardRepository dashboards, DashboardWidgetRepository widgets,
                               IntegrationRepository integrations, JsonMapper jsonMapper) {
        this.versions = versions;
        this.dashboards = dashboards;
        this.widgets = widgets;
        this.integrations = integrations;
        this.jsonMapper = jsonMapper;
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    /** Saves the dashboard as it is now, unless a version was saved in the last ten minutes. */
    @Transactional
    public void beforeChange(UUID dashboardId) {
        if (dashboardId == null) return;
        ZonedDateTime now = ZonedDateTime.now(clock);
        boolean recent = versions.findFirstByDashboardIdOrderByCreatedAtDesc(dashboardId)
                .map(latest -> latest.getCreatedAt().isAfter(now.minus(SESSION))).orElse(false);
        if (!recent) dashboards.findById(dashboardId).ifPresent(dashboard -> save(dashboard, "EDIT"));
    }

    private void save(Dashboard dashboard, String reason) {
        List<SavedWidget> state = widgets.findAllByDashboardId(dashboard.getId()).stream()
                .sorted(Comparator.comparingInt(DashboardWidget::getPositionY).thenComparingInt(DashboardWidget::getPositionX))
                .map(widget -> new SavedWidget(widget.getIntegration() == null ? null : widget.getIntegration().getId(), widget.getType().name(),
                        widget.getPositionX(), widget.getPositionY(), widget.getWidth(), widget.getHeight(), widget.getSettings()))
                .toList();
        versions.save(DashboardVersion.builder()
                .dashboardId(dashboard.getId())
                .userId(dashboard.getUserId())
                .name(dashboard.getName())
                .icon(dashboard.getIcon())
                .reason(reason)
                .widgets(jsonMapper.writeValueAsString(state))
                .widgetCount(state.size())
                .createdAt(ZonedDateTime.now(clock))
                .build());
        List<DashboardVersion> all = versions.findByDashboardIdOrderByCreatedAtDesc(dashboard.getId());
        if (all.size() > KEPT) versions.deleteAll(all.subList(KEPT, all.size()));
    }

    public List<VersionInfo> list(UUID dashboardId, UUID userId) {
        owned(dashboardId, userId);
        return versions.findByDashboardIdOrderByCreatedAtDesc(dashboardId).stream()
                .map(version -> new VersionInfo(version.getId(), version.getName(), version.getIcon(), version.getReason(),
                        version.getWidgetCount(), version.getCreatedAt()))
                .toList();
    }

    /**
     * Puts the dashboard back as it was in a version. The current state is saved first. Widgets of integrations that
     * were deleted since are left out.
     */
    @Transactional
    public RestoreResult restore(UUID dashboardId, UUID versionId, UUID userId) {
        Dashboard dashboard = owned(dashboardId, userId);
        DashboardVersion version = versions.findByIdAndDashboardId(versionId, dashboardId)
                .orElseThrow(() -> new ResourceNotFoundException("Version not found"));
        save(dashboard, "RESTORE");
        List<SavedWidget> saved = jsonMapper.readValue(version.getWidgets(), new TypeReference<List<SavedWidget>>() {
        });
        widgets.deleteAll(widgets.findAllByDashboardId(dashboardId));
        widgets.flush();
        int restored = 0;
        int skipped = 0;
        for (SavedWidget widget : saved) {
            Optional<Integration> integration = widget.integrationId() == null ? Optional.empty() : integrations.findById(widget.integrationId());
            if (integration.isEmpty()) {
                skipped++;
                continue;
            }
            widgets.save(DashboardWidget.builder()
                    .userId(dashboard.getUserId())
                    .dashboardId(dashboardId)
                    .integration(integration.get())
                    .type(WidgetType.valueOf(widget.type()))
                    .positionX(widget.x())
                    .positionY(widget.y())
                    .width(widget.width())
                    .height(widget.height())
                    .settings(widget.settings())
                    .build());
            restored++;
        }
        dashboard.setName(version.getName());
        dashboard.setIcon(version.getIcon());
        dashboards.save(dashboard);
        return new RestoreResult(restored, skipped);
    }

    private Dashboard owned(UUID dashboardId, UUID userId) {
        Dashboard dashboard = dashboards.findById(dashboardId).orElseThrow(() -> new ResourceNotFoundException("Dashboard not found"));
        if (!dashboard.getUserId().equals(userId)) throw new ResourceNotFoundException("Dashboard not found");
        return dashboard;
    }
}
