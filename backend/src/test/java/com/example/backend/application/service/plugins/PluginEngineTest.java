package com.example.backend.application.service.plugins;

import com.example.backend.application.service.audit.AuditService;
import com.example.backend.application.service.plugins.PluginDefinition.*;
import com.example.backend.application.service.plugins.PluginEngine.View;
import com.example.backend.application.service.problems.ProblemSources.Found;
import com.example.backend.domain.integrations.integration.IntegrationRepository;
import com.example.backend.domain.plugins.IntegrationPluginRepository;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

class PluginEngineTest {
    private static final Map<String, Object> STATS = Map.of("totalItems", 1234, "totalItemPrice", 7508.5, "totalLocations", 11);
    private static final List<Map<String, Object>> ITEMS = List.of(
            Map.of("name", "switch", "parent", Map.of("name", "Rack"), "purchasePrice", 499.99, "archived", false),
            Map.of("name", "Old router", "archived", true),
            Map.of("name", "eredin", "parent", Map.of("name", "Rack"), "purchasePrice", 1890, "archived", false, "manufacturer", "Dell"));

    private final PluginRegistry registry = new PluginRegistry(mock(IntegrationPluginRepository.class), mock(IntegrationRepository.class),
            mock(AuditService.class), JsonMapper.builder().build());

    // Templates

    @Test
    void readsPathsThroughMapsListsAndNamedAnswers() {
        Map<String, Object> answers = Map.of("$stats", STATS, "$items", Map.of("items", ITEMS));
        assertEquals(1234, PluginTemplates.resolve(null, answers, "$stats.totalItems"));
        assertEquals("eredin", PluginTemplates.resolve(null, answers, "$items.items.2.name"));
        assertEquals(3, PluginTemplates.resolve(null, answers, "$items.items.length"));
        assertEquals("Rack", PluginTemplates.resolve(ITEMS.get(0), answers, "parent.name"));
        assertNull(PluginTemplates.resolve(ITEMS.get(1), answers, "parent.name"));
        assertNull(PluginTemplates.resolve(ITEMS, answers, "9.name"));
    }

    @Test
    void fillsTemplatesWithFormats() {
        Map<String, Object> item = Map.of("price", 1234567.891, "size", 1610612736L, "load", 42.5, "seen", 1795456683, "up", 3900, "day", "2026-12-13T00:00:00Z");
        assertEquals("1,234,567.89 · 1.5 GB · 42.5% · 2026-11-23 · 1 h 5 min · 2026-12-13",
                PluginTemplates.render("{{price|number}} · {{size|bytes}} · {{load|percent}} · {{seen|date}} · {{up|duration}} · {{day|date}}", item, Map.of()));
        assertEquals("Homebox", PluginTemplates.render("Homebox {{missing}}", item, Map.of()));
        assertEquals("3", PluginTemplates.render("{{n}}", Map.of("n", 3.0), Map.of()));
    }

    @Test
    void testsConditions() {
        Map<String, Object> item = Map.of("archived", true, "count", 3, "state", "down", "note", "");
        assertTrue(PluginTemplates.test(new Condition("archived", "true", null, null, null, null, null), item, Map.of()));
        assertTrue(PluginTemplates.test(new Condition("count", 3.0, null, null, null, null, null), item, Map.of()));
        assertTrue(PluginTemplates.test(new Condition("state", null, null, List.of("down", "error"), null, null, null), item, Map.of()));
        assertTrue(PluginTemplates.test(new Condition("count", null, null, null, 2.0, null, null), item, Map.of()));
        assertFalse(PluginTemplates.test(new Condition("count", null, null, null, null, 3.0, null), item, Map.of()));
        assertFalse(PluginTemplates.test(new Condition("note", null, null, null, null, null, true), item, Map.of()));
        assertTrue(PluginTemplates.test(new Condition("missing", null, null, null, null, null, false), item, Map.of()));
        assertTrue(PluginTemplates.test(new Condition("state", null, "up", null, null, null, null), item, Map.of()));
    }

    // Views

    @Test
    void buildsTilesFromNamedAnswers() {
        Widget widget = new Widget("overview", "Overview", null, null, null, null, null, Map.of("stats", "/s", "status", "/v"),
                new Tiles("Homebox {{$status.build.version}}", List.of(
                        new Tile("Items", "{{$stats.totalItems|number}}", "{{$stats.totalLocations}} locations"),
                        new Tile("Missing", "{{$stats.nothing}}", null))), null);

        View view = PluginEngine.view(widget, Map.of("$stats", STATS, "$status", Map.of("build", Map.of("version", "0.27.1"))));

        assertEquals("tiles", view.kind());
        assertEquals("Homebox 0.27.1", view.heading());
        assertEquals(new PluginEngine.TileView("Items", "1,234", "11 locations"), view.tiles().get(0));
        assertEquals("-", view.tiles().get(1).value());
        assertNull(view.tiles().get(1).detail());
    }

    @Test
    void listsRowsFilteredSortedAndLimited() {
        Widget widget = new Widget("items", "Items", null, null, null, null, "/items", null, null,
                new Rows("items", new Condition("archived", null, true, null, null, null, null), "-purchasePrice", 1,
                        "{{name}}", "{{parent.name}}", List.of("{{manufacturer}}", "{{purchasePrice|number}}"),
                        new Status("parent.name", Map.of("Rack", "good"), "idle"), "{{count}} items", null));

        View view = PluginEngine.view(widget, Map.of("$", Map.of("items", ITEMS)));

        assertEquals("rows", view.kind());
        assertEquals(List.of(new PluginEngine.RowView("eredin", "Rack", "good", List.of("Dell", "1,890"))), view.rows());
        assertEquals("1 items", view.summary());
        assertEquals("Nothing to show", view.emptyText());
    }

    @Test
    void reportsProblemsForMatchingItemsAndForTiles() {
        Widget health = new Widget("health", "Health", null, null, null, null, "/h", null, null,
                new Rows("data", null, null, null, "{{object}}", null, null, null, null, null));
        List<Found> found = PluginEngine.problems(new Problem("health", new Condition("issue", null, null, null, null, null, true), "warning",
                "Bazarr: {{object}}", "{{issue}}"), health, Map.of("$", Map.of("data", List.of(
                Map.of("object", "Sonarr", "issue", "unreachable"), Map.of("object", "Radarr", "issue", "")))));
        assertEquals(List.of(new Found("warning", "Bazarr: Sonarr", "unreachable", "plugin/health/Bazarr: Sonarr")), found);

        Widget overview = new Widget("overview", "Overview", null, null, null, null, null, Map.of("badges", "/b"),
                new Tiles(null, List.of(new Tile("Paused", "{{$badges.providers}}", null))), null);
        Problem paused = new Problem("overview", new Condition("$badges.providers", null, null, null, 0.0, null, null), "warning",
                "Bazarr paused {{$badges.providers}} subtitle providers", null);
        assertEquals("Bazarr paused 2 subtitle providers", PluginEngine.problems(paused, overview, Map.of("$badges", Map.of("providers", 2))).get(0).title());
        assertTrue(PluginEngine.problems(paused, overview, Map.of("$badges", Map.of("providers", 0))).isEmpty());
    }

    // Checks

    @Test
    void theBuiltInPluginsAreValid() {
        assertEquals(List.of("bazarr-lite", "homebox-lite"), registry.all().stream().map(loaded -> loaded.definition().id()).sorted().toList());
        assertTrue(registry.all().stream().allMatch(PluginRegistry.Loaded::builtIn));
    }

    @Test
    void listsEveryMistakeAtOnce() {
        PluginRegistry.InvalidPluginException error = assertThrows(PluginRegistry.InvalidPluginException.class, () -> registry.parse("""
                {"format": 1, "id": "Bad Id", "name": "", "auth": ["OAUTH"], "test": "https://evil.example/",
                 "widgets": [{"key": "a", "name": "A", "request": "/x/../../etc", "rows": {"list": "", "title": "{{x|weird}}",
                              "status": {"field": "s", "map": {"1": "pink"}}}},
                             {"key": "a", "name": "B", "request": "/ok", "requests": {"two": "/y"}, "tiles": {"items": []}}],
                 "problems": [{"widget": "nope", "when": {"field": "x"}, "severity": "info", "title": "t"}]}
                """));
        List<String> errors = error.errors();
        for (String expected : List.of("\"id\"", "\"name\" is needed", "Unknown login method \"OAUTH\"", "test must be a path",
                "widgets[0].request must be a path", "unknown format \"weird\"", "\"pink\" must be good", "Two widgets are called \"a\"",
                "either \"request\" or \"requests\"", "1–12 tiles", "problems[0].widget", "exactly one of", "\"bad\" or \"warning\"")) {
            assertTrue(errors.stream().anyMatch(message -> message.contains(expected)), () -> expected + " not in " + errors);
        }
    }

    @Test
    void refusesUnknownFieldsAndPathsThatLeaveTheService() {
        assertTrue(assertThrows(PluginRegistry.InvalidPluginException.class, () -> registry.parse("{\"format\": 1, \"id\": \"x1\", \"colour\": \"red\"}"))
                .getMessage().contains("colour"));
        for (String path : List.of("//evil.example/x", "/api?u=http://evil", "/a/{id}", "/a b", "/@evil", "api/status", "/a\\b")) {
            List<String> errors = new ArrayList<>();
            PluginValidator.path(errors, "request", path, true);
            assertFalse(errors.isEmpty(), path);
        }
        List<String> fine = new ArrayList<>();
        PluginValidator.path(fine, "request", "/api/v1/entities?pageSize=100&order=asc", true);
        assertTrue(fine.isEmpty());
    }
}
