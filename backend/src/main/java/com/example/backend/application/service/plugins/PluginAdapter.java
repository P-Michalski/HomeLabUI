package com.example.backend.application.service.plugins;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.application.service.plugins.PluginDefinition.Widget;
import com.example.backend.application.service.problems.ProblemSources.Found;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/** Every integration added from a plugin goes through here; the plugin decides what it asks and shows. */
@Component
@RequiredArgsConstructor
public class PluginAdapter implements IntegrationAdapter {
    /** The widget setting that names which of the plugin's widgets it is. */
    public static final String WIDGET_SETTING = "pluginWidget";

    private final PluginRegistry registry;
    private final PluginEngine engine;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.PLUGIN;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        PluginDefinition plugin = registry.require(PluginRegistry.pluginIdOf(integration));
        Object key = widget.getSettings() == null ? null : widget.getSettings().get(WIDGET_SETTING);
        Widget definition = plugin.widgets().stream().filter(candidate -> candidate.key().equals(key)).findFirst()
                .orElseThrow(() -> new IllegalStateException("The plugin " + plugin.name() + " has no widget \"" + key + "\"."));
        return engine.render(plugin, definition, integration);
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Plugin widgets have no actions.");
    }

    @Override
    public void testConnection(Integration integration) {
        engine.test(registry.require(PluginRegistry.pluginIdOf(integration)), integration);
    }

    @Override
    public Optional<List<Found>> problems(Integration integration) {
        PluginDefinition plugin = registry.require(PluginRegistry.pluginIdOf(integration));
        return plugin.problems() == null || plugin.problems().isEmpty() ? Optional.empty() : Optional.of(engine.problems(plugin, integration));
    }
}
