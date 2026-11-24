package com.example.backend.application.service.plugins;

import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.plugins.PluginDefinition.*;
import com.example.backend.application.service.problems.ProblemSources.Found;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

import java.util.*;
import java.util.function.Function;

/**
 * Runs a plugin: asks the service its widget's requests and turns the answers into what the widget shows. The
 * result has the same shape the frontend draws for built-in widgets (tiles, or rows), so one presenter draws them.
 */
@Component
@RequiredArgsConstructor
public class PluginEngine {
    static final int DEFAULT_ROWS = 50;

    private final IntegrationHttpClientFactory httpClients;

    /** A tile as the frontend draws it. */
    public record TileView(String label, String value, String detail) {
    }

    public record RowView(String title, String subtitle, String status, List<String> meta) {
    }

    /** What a plugin widget shows: kind "tiles" with tiles, or kind "rows" with rows. */
    public record View(String kind, String heading, List<TileView> tiles, String summary, String emptyText, List<RowView> rows) {
    }

    public View render(PluginDefinition plugin, Widget widget, Integration integration) {
        return view(widget, fetch(plugin, widget, integration));
    }

    public void test(PluginDefinition plugin, Integration integration) {
        RestClient client = httpClients.getRestClientBuilder(integration).build();
        ApiResponses.guarded(plugin.name(), () -> client.get().uri(plugin.test()).retrieve().body(Object.class));
    }

    /** The answers of a widget's requests, by name ("$" for a single request, "$name" for named ones). */
    Map<String, Object> fetch(PluginDefinition plugin, Widget widget, Integration integration) {
        RestClient client = httpClients.getRestClientBuilder(integration).build();
        Function<String, Object> get = path -> ApiResponses.guarded(plugin.name(), () -> client.get().uri(path).retrieve().body(Object.class));
        Map<String, Object> answers = new HashMap<>();
        if (widget.request() != null) {
            answers.put("$", get.apply(widget.request()));
        } else {
            widget.requests().forEach((name, path) -> answers.put("$" + name, get.apply(path)));
        }
        return answers;
    }

    /** The answers turned into tiles or rows. */
    static View view(Widget widget, Map<String, Object> answers) {
        Object root = answers.getOrDefault("$", answers);
        if (widget.tiles() != null) {
            Tiles tiles = widget.tiles();
            List<TileView> views = tiles.items().stream()
                    .map(tile -> new TileView(tile.label(), blankToDash(PluginTemplates.render(tile.value(), root, answers)),
                            blankToNull(PluginTemplates.render(tile.detail(), root, answers))))
                    .toList();
            return new View("tiles", blankToNull(PluginTemplates.render(tiles.heading(), root, answers)), views, null, null, null);
        }
        Rows rows = widget.rows();
        List<Object> items = items(rows, root, answers);
        List<RowView> views = items.stream().map(item -> new RowView(
                blankToDash(PluginTemplates.render(rows.title(), item, answers)),
                blankToNull(PluginTemplates.render(rows.subtitle(), item, answers)),
                status(rows.status(), item, answers),
                rows.meta() == null ? List.of() : rows.meta().stream()
                        .map(meta -> PluginTemplates.render(meta, item, answers)).filter(text -> text != null && !text.isBlank()).toList()))
                .toList();
        Map<String, Object> summaryContext = new HashMap<>();
        summaryContext.put("count", items.size());
        String summary = rows.summary() == null ? null : blankToNull(PluginTemplates.render(rows.summary(), summaryContext, answers));
        return new View("rows", null, null, summary, rows.empty() == null ? "Nothing to show" : rows.empty(), views);
    }

    /** The items a rows widget lists: filtered, sorted and cut to the limit. */
    static List<Object> items(Rows rows, Object root, Map<String, Object> answers) {
        Object list = rows.list().isEmpty() ? root : PluginTemplates.resolve(root, answers, rows.list());
        if (!(list instanceof List<?> values)) return List.of();
        List<Object> items = new ArrayList<>();
        for (Object item : values) {
            if (PluginTemplates.test(rows.where(), item, answers)) items.add(item);
        }
        if (rows.sort() != null && !rows.sort().isBlank()) {
            boolean descending = rows.sort().startsWith("-");
            String field = descending ? rows.sort().substring(1) : rows.sort();
            Comparator<Object> order = Comparator.comparing(item -> sortKey(PluginTemplates.resolve(item, answers, field)), PluginEngine::compareKeys);
            items.sort(descending ? order.reversed() : order);
        }
        return items.subList(0, Math.min(items.size(), rows.limit() == null ? DEFAULT_ROWS : rows.limit()));
    }

    private static Comparable<?> sortKey(Object value) {
        if (value instanceof Number number) return number.doubleValue();
        return value == null ? "" : String.valueOf(value).toLowerCase(Locale.ROOT);
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    private static int compareKeys(Comparable a, Comparable b) {
        if (a.getClass() != b.getClass()) return a instanceof Double ? -1 : 1;
        return a.compareTo(b);
    }

    private static String status(Status status, Object item, Map<String, Object> answers) {
        if (status == null) return null;
        Object value = PluginTemplates.resolve(item, answers, status.field());
        if (status.map() != null && value != null) {
            for (Map.Entry<String, String> entry : status.map().entrySet()) {
                if (PluginTemplates.same(value, entry.getKey())) return entry.getValue();
            }
        }
        return status.otherwise();
    }

    /**
     * The plugin's problems for one integration: for each rule, every row item (or the answer of a tiles widget) that
     * meets its condition. A widget whose service fails is skipped; the integration watcher reports it unreachable.
     */
    public List<Found> problems(PluginDefinition plugin, Integration integration) {
        if (plugin.problems() == null || plugin.problems().isEmpty()) return List.of();
        Map<String, Map<String, Object>> answersByWidget = new HashMap<>();
        List<Found> found = new ArrayList<>();
        for (Problem problem : plugin.problems()) {
            Widget widget = plugin.widgets().stream().filter(candidate -> candidate.key().equals(problem.widget())).findFirst().orElseThrow();
            Map<String, Object> answers = answersByWidget.computeIfAbsent(widget.key(), key -> fetch(plugin, widget, integration));
            found.addAll(problems(problem, widget, answers));
        }
        return found;
    }

    static List<Found> problems(Problem problem, Widget widget, Map<String, Object> answers) {
        Object root = answers.getOrDefault("$", answers);
        List<Object> items = widget.rows() != null ? items(widget.rows(), root, answers) : List.of(root);
        List<Found> found = new ArrayList<>();
        for (Object item : items) {
            if (!PluginTemplates.test(problem.when(), item, answers)) continue;
            String title = PluginTemplates.render(problem.title(), item, answers);
            found.add(new Found(problem.severity(), title, blankToNull(PluginTemplates.render(problem.detail(), item, answers)),
                    "plugin/" + widget.key() + "/" + title));
        }
        return found;
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private static String blankToDash(String value) {
        return value == null || value.isBlank() ? "-" : value;
    }
}
