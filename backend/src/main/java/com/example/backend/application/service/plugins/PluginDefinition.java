package com.example.backend.application.service.plugins;

import java.util.List;
import java.util.Map;

/**
 * A declarative integration: what to ask a service and how to show the answers, written as JSON instead of code.
 * <p>
 * Requests are paths relative to the integration's address, so a plugin can only reach the service it was added
 * for. Values are picked from the JSON answers with templates: {@code {{totalItems}}} reads a field of the current
 * object, {@code {{$status.build.version}}} a field of a named request, and {@code {{purchasePrice|number}}} formats
 * it. A path walks objects with dots and lists with numbers ({@code items.0.name}).
 *
 * @param auth     login methods the service accepts: NONE, BASIC, BEARER_TOKEN, CUSTOM_HEADER or QUERY_PARAM
 * @param test     the path that must answer for the connection test
 * @param problems conditions on widget data that the problem log reports
 */
public record PluginDefinition(int format, String id, String name, String description, String version, String author,
                               String icon, String homepage, List<String> auth, String defaultHeader, String test,
                               List<Widget> widgets, List<Problem> problems) {

    /**
     * One widget: one or more requests and either tiles or rows.
     *
     * @param request  a single path; its answer is "$"
     * @param requests named paths, read as "$name"
     */
    public record Widget(String key, String name, String category, String description, Integer width, Integer height,
                         String request, Map<String, String> requests, Tiles tiles, Rows rows) {
    }

    public record Tiles(String heading, List<Tile> items) {
    }

    public record Tile(String label, String value, String detail) {
    }

    /**
     * A list: the items at {@code list}, each shown as a row.
     *
     * @param list    path to the list in the answer ("items", "$wanted.data", or "" for an answer that is a list)
     * @param where   only items that meet this condition
     * @param sort    field to sort by; prefix "-" for descending
     * @param summary a line above the rows; {{count}} is the number of items
     */
    public record Rows(String list, Condition where, String sort, Integer limit, String title, String subtitle,
                       List<String> meta, Status status, String summary, String empty) {
    }

    /** A row's colour: the value at {@code field} looked up in {@code map}, else {@code otherwise}. */
    public record Status(String field, Map<String, String> map, String otherwise) {
    }

    /**
     * A test on one field: exactly one of the comparisons is used.
     */
    public record Condition(String field, Object equals, Object notEquals, List<Object> in, Double above, Double below,
                            Boolean exists) {
    }

    /**
     * A problem: every item of a widget's rows (or the widget's answer, for tiles) that meets the condition.
     *
     * @param severity bad or warning
     */
    public record Problem(String widget, Condition when, String severity, String title, String detail) {
    }
}
