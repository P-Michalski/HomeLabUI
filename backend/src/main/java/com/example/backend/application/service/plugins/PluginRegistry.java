package com.example.backend.application.service.plugins;

import com.example.backend.application.service.audit.AuditService;
import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.plugins.IntegrationPlugin;
import com.example.backend.domain.plugins.IntegrationPluginRepository;
import com.example.backend.domain.user.User;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.ZonedDateTime;
import java.util.*;

/**
 * The plugins the app knows: built-in ones from {@code classpath:plugins/*.json}, which cannot be changed, and ones
 * an administrator uploaded, kept in the database. Every plugin is checked by {@link PluginValidator} first.
 */
@Slf4j
@Service
public class PluginRegistry {
    static final int MAX_BYTES = 64 * 1024;
    public static final String SETTING = "pluginId";

    private final IntegrationPluginRepository stored;
    private final IntegrationRepository integrations;
    private final AuditService audit;
    private final JsonMapper jsonMapper;
    private final Map<String, Loaded> builtIn = new LinkedHashMap<>();

    /** A plugin and the JSON it came from. */
    public record Loaded(PluginDefinition definition, String json, boolean builtIn) {
    }

    /** A plugin that does not pass the checks, with every reason. */
    public static class InvalidPluginException extends IllegalStateException {
        private final List<String> errors;

        public InvalidPluginException(List<String> errors) {
            super("The plugin is not valid: " + String.join(" ", errors));
            this.errors = errors;
        }

        public List<String> errors() {
            return errors;
        }
    }

    public PluginRegistry(IntegrationPluginRepository stored, IntegrationRepository integrations, AuditService audit, JsonMapper jsonMapper) {
        this.stored = stored;
        this.integrations = integrations;
        this.audit = audit;
        this.jsonMapper = jsonMapper;
        loadBuiltIn();
    }

    private void loadBuiltIn() {
        try {
            for (Resource resource : new PathMatchingResourcePatternResolver().getResources("classpath:plugins/*.json")) {
                String json = resource.getContentAsString(StandardCharsets.UTF_8);
                try {
                    PluginDefinition plugin = parse(json);
                    builtIn.put(plugin.id(), new Loaded(plugin, json, true));
                } catch (InvalidPluginException e) {
                    log.error("Built-in plugin {} is not valid: {}", resource.getFilename(), e.errors());
                }
            }
        } catch (IOException e) {
            log.error("Could not read the built-in plugins: {}", e.getMessage());
        }
    }

    /** Reads and checks a plugin; unknown fields are mistakes too, so a typo does not go unnoticed. */
    public PluginDefinition parse(String json) {
        if (json == null || json.isBlank()) throw new InvalidPluginException(List.of("The plugin is empty."));
        if (json.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) throw new InvalidPluginException(List.of("A plugin can be at most 64 KB."));
        PluginDefinition plugin;
        try {
            plugin = jsonMapper.readerFor(PluginDefinition.class).with(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).readValue(json);
        } catch (JacksonException e) {
            throw new InvalidPluginException(List.of("Not valid plugin JSON: " + e.getOriginalMessage()));
        }
        List<String> errors = PluginValidator.errors(plugin);
        if (!errors.isEmpty()) throw new InvalidPluginException(errors);
        return plugin;
    }

    public List<Loaded> all() {
        List<Loaded> all = new ArrayList<>(builtIn.values());
        for (IntegrationPlugin plugin : stored.findAll()) {
            try {
                all.add(new Loaded(parse(plugin.getDefinition()), plugin.getDefinition(), false));
            } catch (InvalidPluginException e) {
                log.warn("Stored plugin {} is no longer valid: {}", plugin.getId(), e.errors());
            }
        }
        all.sort(Comparator.comparing(loaded -> loaded.definition().name(), String.CASE_INSENSITIVE_ORDER));
        return all;
    }

    public Optional<Loaded> find(String id) {
        if (id == null) return Optional.empty();
        if (builtIn.containsKey(id)) return Optional.of(builtIn.get(id));
        return stored.findById(id).map(plugin -> new Loaded(parse(plugin.getDefinition()), plugin.getDefinition(), false));
    }

    public PluginDefinition require(String id) {
        return find(id).map(Loaded::definition)
                .orElseThrow(() -> new IllegalStateException("The plugin \"" + id + "\" is not installed."));
    }

    /** The plugin an integration was added from. */
    public static String pluginIdOf(Integration integration) {
        Object id = integration.getSettings() == null ? null : integration.getSettings().get(SETTING);
        return id == null ? null : String.valueOf(id);
    }

    /** How many integrations use each plugin. */
    public Map<String, Long> usage() {
        Map<String, Long> usage = new HashMap<>();
        for (Integration integration : integrations.findAll()) {
            if (integration.getType() == IntegrationType.PLUGIN && pluginIdOf(integration) != null) usage.merge(pluginIdOf(integration), 1L, Long::sum);
        }
        return usage;
    }

    /** Adds a plugin or replaces an uploaded one with the same ID. Built-in plugins cannot be replaced. */
    @Transactional
    public PluginDefinition save(String json, User by) {
        PluginDefinition plugin = parse(json);
        if (builtIn.containsKey(plugin.id())) {
            throw new InvalidPluginException(List.of("\"" + plugin.id() + "\" is the ID of a built-in plugin; choose another."));
        }
        ZonedDateTime now = ZonedDateTime.now();
        IntegrationPlugin row = stored.findById(plugin.id()).orElseGet(() -> IntegrationPlugin.builder().id(plugin.id()).createdAt(now).createdBy(by).build());
        boolean replaced = row.getDefinition() != null;
        row.setDefinition(json);
        row.setUpdatedAt(now);
        stored.save(row);
        audit.record(AuditAction.PLUGIN_SAVED, true, plugin.name(), (replaced ? "replaced " : "added ") + plugin.id() + " " + Objects.toString(plugin.version(), ""));
        return plugin;
    }

    /** Removes an uploaded plugin that no integration uses. */
    @Transactional
    public void delete(String id) {
        if (builtIn.containsKey(id)) throw new IllegalStateException("Built-in plugins cannot be removed.");
        IntegrationPlugin row = stored.findById(id).orElseThrow(() -> new IllegalStateException("The plugin \"" + id + "\" is not installed."));
        long used = usage().getOrDefault(id, 0L);
        if (used > 0) throw new IllegalStateException("Remove the " + used + " integrations that use this plugin first.");
        stored.delete(row);
        audit.record(AuditAction.PLUGIN_DELETED, true, id, null);
    }
}
