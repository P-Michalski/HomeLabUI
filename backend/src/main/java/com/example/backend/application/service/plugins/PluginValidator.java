package com.example.backend.application.service.plugins;

import com.example.backend.application.service.plugins.PluginDefinition.*;

import java.util.*;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Checks a plugin before it is saved, and lists every mistake at once so the author can fix them together. The
 * rules keep a plugin to its own service: requests are paths on the integration's address, never full addresses.
 */
public final class PluginValidator {
    static final int FORMAT = 1;
    static final Set<String> AUTH = Set.of("NONE", "BASIC", "BEARER_TOKEN", "CUSTOM_HEADER", "QUERY_PARAM");
    static final Set<String> ROW_STATUS = Set.of("good", "warning", "bad", "idle");
    static final Set<String> SEVERITY = Set.of("bad", "warning");
    private static final Pattern ID = Pattern.compile("[a-z0-9][a-z0-9-]{1,39}");
    private static final Pattern KEY = Pattern.compile("[a-z0-9][a-z0-9-]{0,39}");
    private static final Pattern REQUEST_NAME = Pattern.compile("[a-z][a-zA-Z0-9]{0,29}");
    private static final Pattern HEADER = Pattern.compile("[A-Za-z0-9-]{1,64}");
    private static final Pattern ICON = Pattern.compile("pi-[a-z0-9-]{1,40}");
    static final int MAX_WIDGETS = 12;
    static final int MAX_REQUESTS = 6;
    static final int MAX_PROBLEMS = 20;
    static final int MAX_TEXT = 300;

    private PluginValidator() {
    }

    public static List<String> errors(PluginDefinition plugin) {
        List<String> errors = new ArrayList<>();
        if (plugin == null) return List.of("The plugin is empty.");
        if (plugin.format() != FORMAT) errors.add("\"format\" must be " + FORMAT + ".");
        if (plugin.id() == null || !ID.matcher(plugin.id()).matches()) errors.add("\"id\" must be 2–40 lower-case letters, digits or dashes.");
        text(errors, "name", plugin.name(), true, 60);
        text(errors, "description", plugin.description(), false, MAX_TEXT);
        text(errors, "version", plugin.version(), false, 20);
        text(errors, "author", plugin.author(), false, 60);
        if (plugin.icon() != null && !ICON.matcher(plugin.icon()).matches()) errors.add("\"icon\" must be a PrimeIcons name such as \"pi-box\".");
        if (plugin.homepage() != null && !plugin.homepage().matches("https?://[^\\s]{1,200}")) errors.add("\"homepage\" must be an http(s) address.");
        if (plugin.auth() == null || plugin.auth().isEmpty()) {
            errors.add("\"auth\" must list at least one login method.");
        } else {
            plugin.auth().stream().filter(method -> !AUTH.contains(method))
                    .forEach(method -> errors.add("Unknown login method \"" + method + "\"; use " + String.join(", ", new TreeSet<>(AUTH)) + "."));
        }
        if (plugin.defaultHeader() != null && !HEADER.matcher(plugin.defaultHeader()).matches()) errors.add("\"defaultHeader\" is not a header name.");
        path(errors, "test", plugin.test(), true);

        List<Widget> widgets = plugin.widgets() == null ? List.of() : plugin.widgets();
        if (widgets.isEmpty()) errors.add("A plugin needs at least one widget.");
        if (widgets.size() > MAX_WIDGETS) errors.add("At most " + MAX_WIDGETS + " widgets.");
        Set<String> keys = new HashSet<>();
        for (int i = 0; i < widgets.size(); i++) {
            Widget widget = widgets.get(i);
            String where = "widgets[" + i + "]";
            if (widget == null) {
                errors.add(where + " is empty.");
                continue;
            }
            if (widget.key() == null || !KEY.matcher(widget.key()).matches()) errors.add(where + ".key must be lower-case letters, digits or dashes.");
            else if (!keys.add(widget.key())) errors.add("Two widgets are called \"" + widget.key() + "\".");
            text(errors, where + ".name", widget.name(), true, 60);
            text(errors, where + ".category", widget.category(), false, 30);
            text(errors, where + ".description", widget.description(), false, MAX_TEXT);
            size(errors, where + ".width", widget.width(), 2, 24);
            size(errors, where + ".height", widget.height(), 1, 20);
            boolean single = widget.request() != null;
            boolean named = widget.requests() != null && !widget.requests().isEmpty();
            if (single == named) errors.add(where + " needs either \"request\" or \"requests\".");
            if (single) path(errors, where + ".request", widget.request(), true);
            if (named) {
                if (widget.requests().size() > MAX_REQUESTS) errors.add(where + " has more than " + MAX_REQUESTS + " requests.");
                widget.requests().forEach((name, path) -> {
                    if (!REQUEST_NAME.matcher(name).matches()) errors.add(where + ".requests: \"" + name + "\" must be a letter followed by letters or digits.");
                    path(errors, where + ".requests." + name, path, true);
                });
            }
            if ((widget.tiles() == null) == (widget.rows() == null)) errors.add(where + " needs either \"tiles\" or \"rows\".");
            if (widget.tiles() != null) tiles(errors, where + ".tiles", widget.tiles());
            if (widget.rows() != null) rows(errors, where + ".rows", widget.rows());
        }

        List<Problem> problems = plugin.problems() == null ? List.of() : plugin.problems();
        if (problems.size() > MAX_PROBLEMS) errors.add("At most " + MAX_PROBLEMS + " problems.");
        for (int i = 0; i < problems.size(); i++) {
            Problem problem = problems.get(i);
            String where = "problems[" + i + "]";
            if (problem == null) {
                errors.add(where + " is empty.");
                continue;
            }
            if (!keys.contains(Objects.toString(problem.widget(), ""))) errors.add(where + ".widget must name one of the widgets.");
            if (problem.when() == null) errors.add(where + " needs \"when\".");
            else condition(errors, where + ".when", problem.when());
            if (!SEVERITY.contains(Objects.toString(problem.severity(), ""))) errors.add(where + ".severity must be \"bad\" or \"warning\".");
            template(errors, where + ".title", problem.title(), true);
            template(errors, where + ".detail", problem.detail(), false);
        }
        return errors;
    }

    private static void tiles(List<String> errors, String where, Tiles tiles) {
        template(errors, where + ".heading", tiles.heading(), false);
        if (tiles.items() == null || tiles.items().isEmpty() || tiles.items().size() > 12) errors.add(where + ".items needs 1–12 tiles.");
        else for (int i = 0; i < tiles.items().size(); i++) {
            Tile tile = tiles.items().get(i);
            if (tile == null) {
                errors.add(where + ".items[" + i + "] is empty.");
                continue;
            }
            text(errors, where + ".items[" + i + "].label", tile.label(), true, 40);
            template(errors, where + ".items[" + i + "].value", tile.value(), true);
            template(errors, where + ".items[" + i + "].detail", tile.detail(), false);
        }
    }

    private static void rows(List<String> errors, String where, Rows rows) {
        if (rows.list() == null) errors.add(where + ".list is needed (\"\" when the answer itself is the list).");
        if (rows.where() != null) condition(errors, where + ".where", rows.where());
        if (rows.limit() != null && (rows.limit() < 1 || rows.limit() > 200)) errors.add(where + ".limit must be 1–200.");
        template(errors, where + ".title", rows.title(), true);
        template(errors, where + ".subtitle", rows.subtitle(), false);
        template(errors, where + ".summary", rows.summary(), false);
        text(errors, where + ".empty", rows.empty(), false, 80);
        if (rows.meta() != null) {
            if (rows.meta().size() > 4) errors.add(where + ".meta has more than 4 entries.");
            rows.meta().forEach(meta -> template(errors, where + ".meta", meta, true));
        }
        if (rows.status() != null) {
            if (rows.status().field() == null) errors.add(where + ".status.field is needed.");
            Stream.concat(rows.status().map() == null ? Stream.empty() : rows.status().map().values().stream(), Stream.ofNullable(rows.status().otherwise()))
                    .filter(status -> !ROW_STATUS.contains(status))
                    .forEach(status -> errors.add(where + ".status: \"" + status + "\" must be good, warning, bad or idle."));
        }
    }

    private static void condition(List<String> errors, String where, Condition condition) {
        if (condition.field() == null || condition.field().isBlank()) errors.add(where + ".field is needed.");
        long tests = Stream.of(condition.equals(), condition.notEquals(), condition.in(), condition.above(), condition.below(), condition.exists())
                .filter(Objects::nonNull).count();
        if (tests != 1) errors.add(where + " needs exactly one of equals, notEquals, in, above, below or exists.");
    }

    private static void template(List<String> errors, String where, String value, boolean required) {
        text(errors, where, value, required, MAX_TEXT);
        PluginTemplates.formatsIn(value).stream().filter(format -> !PluginTemplates.FORMATS.contains(format))
                .forEach(format -> errors.add(where + ": unknown format \"" + format + "\"; use " + String.join(", ", new TreeSet<>(PluginTemplates.FORMATS)) + "."));
    }

    private static void text(List<String> errors, String where, String value, boolean required, int max) {
        if (value == null || value.isBlank()) {
            if (required) errors.add("\"" + where + "\" is needed.");
        } else if (value.length() > max) {
            errors.add("\"" + where + "\" is longer than " + max + " characters.");
        }
    }

    private static void size(List<String> errors, String where, Integer value, int min, int max) {
        if (value != null && (value < min || value > max)) errors.add(where + " must be " + min + "–" + max + ".");
    }

    /**
     * A request path: it starts with one "/", stays on the service (no scheme, no "//", no "..") and has no
     * placeholders, so nothing from an answer can steer where the next request goes.
     */
    static void path(List<String> errors, String where, String value, boolean required) {
        if (value == null || value.isBlank()) {
            if (required) errors.add(where + " is needed.");
            return;
        }
        if (!value.startsWith("/") || value.startsWith("//") || value.contains("://") || value.contains("..") || value.contains("\\")
                || value.contains("{") || value.contains("}") || value.contains("@") || value.length() > 300 || value.chars().anyMatch(Character::isWhitespace)) {
            errors.add(where + " must be a path on the service, such as \"/api/status\".");
        }
    }
}
