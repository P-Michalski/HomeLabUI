package com.example.backend.application.service.integrations.core;

import com.example.backend.application.dto.integrations.widget.WidgetOptionDto;
import com.example.backend.application.service.map.Topology;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;

import java.util.List;
import java.util.Map;

public interface IntegrationAdapter {
    IntegrationType getSupportedType();

    Object getWidgetData(DashboardWidget widget, Integration integration);

    void executeAction(
            DashboardWidget widget,
            Integration integration,
            String action,
            Map<String, Object> params
    );

    void testConnection(Integration integration);

    /** Choices for widgets that show one specific item. Most widgets have none. */
    /**
     * Problems the integration finds itself, for integrations whose checks are not fixed in ProblemSources (plugins).
     * Empty means the integration has no such checks; a list (also an empty one) means it was checked.
     */
    default java.util.Optional<List<com.example.backend.application.service.problems.ProblemSources.Found>> problems(Integration integration) {
        return java.util.Optional.empty();
    }

    /** The name the problem log keeps the problems from {@link #problems} under. */
    default String problemSource() {
        return "PLUGIN";
    }

    default List<WidgetOptionDto> getWidgetOptions(DashboardWidget widget, Integration integration) {
        return List.of();
    }

    /** Numbers to record every few minutes for the history widgets. Most integrations record none. */
    default Map<String, Double> collectMetrics(Integration integration) {
        return Map.of();
    }

    /**
     * The machines, containers and devices this integration sees, for the homelab map. Null when the integration
     * only describes itself, which most do: the map then shows it as a service on the host its address points to.
     */
    default Topology topology(Integration integration) {
        return null;
    }
}
