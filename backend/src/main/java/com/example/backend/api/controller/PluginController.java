package com.example.backend.api.controller;

import com.example.backend.application.service.plugins.PluginDefinition;
import com.example.backend.application.service.plugins.PluginRegistry;
import com.example.backend.application.service.plugins.PluginRegistry.InvalidPluginException;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Declarative integration plugins. Everyone signed in can read them (the widget catalog needs them); only
 * administrators add, check, download and remove them.
 */
@RestController
@RequestMapping("/api/plugins")
@RequiredArgsConstructor
public class PluginController {
    private final PluginRegistry registry;

    public record WidgetInfo(String key, String name, String category, String description, int width, int height) {
    }

    public record PluginInfo(String id, String name, String description, String version, String author, String icon, String homepage,
                             List<String> auth, String defaultHeader, List<WidgetInfo> widgets, int problems, boolean builtIn, long integrations) {
    }

    public record CheckResult(boolean valid, List<String> errors, PluginInfo plugin) {
    }

    private static PluginInfo info(PluginDefinition plugin, boolean builtIn, long integrations) {
        return new PluginInfo(plugin.id(), plugin.name(), plugin.description(), plugin.version(), plugin.author(),
                Objects.requireNonNullElse(plugin.icon(), "pi-box"), plugin.homepage(), plugin.auth(), plugin.defaultHeader(),
                plugin.widgets().stream().map(widget -> new WidgetInfo(widget.key(), widget.name(),
                        Objects.requireNonNullElse(widget.category(), "Status"), widget.description(),
                        Objects.requireNonNullElse(widget.width(), 8), Objects.requireNonNullElse(widget.height(), widget.tiles() != null ? 3 : 5))).toList(),
                plugin.problems() == null ? 0 : plugin.problems().size(), builtIn, integrations);
    }

    @GetMapping
    public List<PluginInfo> list() {
        Map<String, Long> usage = registry.usage();
        return registry.all().stream().map(loaded -> info(loaded.definition(), loaded.builtIn(), usage.getOrDefault(loaded.definition().id(), 0L))).toList();
    }

    /** The plugin as JSON, to download, change and upload again. */
    @GetMapping(value = "/{id}/json", produces = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasRole('ADMIN')")
    public String json(@PathVariable String id) {
        return registry.find(id).map(PluginRegistry.Loaded::json).orElseThrow(() -> new IllegalStateException("The plugin \"" + id + "\" is not installed."));
    }

    /** Checks a plugin without saving it. */
    @PostMapping(value = "/check", consumes = {MediaType.APPLICATION_JSON_VALUE, MediaType.TEXT_PLAIN_VALUE})
    @PreAuthorize("hasRole('ADMIN')")
    public CheckResult check(@RequestBody String json) {
        try {
            PluginDefinition plugin = registry.parse(json);
            return new CheckResult(true, List.of(), info(plugin, false, 0));
        } catch (InvalidPluginException e) {
            return new CheckResult(false, e.errors(), null);
        }
    }

    @PostMapping(consumes = {MediaType.APPLICATION_JSON_VALUE, MediaType.TEXT_PLAIN_VALUE})
    @PreAuthorize("hasRole('ADMIN')")
    public PluginInfo save(@RequestBody String json, @AuthenticationPrincipal User user) {
        PluginDefinition plugin = registry.save(json, user);
        return info(plugin, false, registry.usage().getOrDefault(plugin.id(), 0L));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        registry.delete(id);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler(InvalidPluginException.class)
    public ResponseEntity<Map<String, Object>> invalid(InvalidPluginException e) {
        return ResponseEntity.badRequest().body(Map.of("message", "The plugin is not valid.", "errors", e.errors()));
    }
}
