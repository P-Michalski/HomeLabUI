package com.example.backend.application.service.plugins;

import com.example.backend.application.service.plugins.PluginDefinition.Condition;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Reads values out of JSON answers for plugins. A path walks maps by key and lists by index, separated by dots;
 * a path starting with "$name" starts at the answer of the request called "name" ("$" alone is the single request).
 * Templates put values into text: "{{path}}" or "{{path|format}}".
 */
public final class PluginTemplates {
    static final Set<String> FORMATS = Set.of("number", "bytes", "percent", "date", "datetime", "duration", "upper", "lower");
    private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{\\s*([^}|]*?)\\s*(?:\\|\\s*([a-z]+)\\s*)?}}");

    private PluginTemplates() {
    }

    /** The value at a path, or null when any step is missing. */
    @SuppressWarnings("unchecked")
    public static Object resolve(Object context, Map<String, Object> answers, String path) {
        if (path == null) return null;
        String rest = path.trim();
        Object value = context;
        if (rest.startsWith("$")) {
            int dot = rest.indexOf('.');
            String name = dot < 0 ? rest : rest.substring(0, dot);
            value = answers.get(name);
            rest = dot < 0 ? "" : rest.substring(dot + 1);
        }
        if (rest.isEmpty()) return value;
        for (String step : rest.split("\\.")) {
            if (value instanceof Map<?, ?> map) {
                value = ((Map<String, Object>) map).get(step);
            } else if (value instanceof List<?> list && step.matches("\\d{1,6}")) {
                int index = Integer.parseInt(step);
                value = index < list.size() ? list.get(index) : null;
            } else if (value instanceof List<?> list && "length".equals(step)) {
                value = list.size();
            } else {
                return null;
            }
        }
        return value;
    }

    /** Fills the placeholders of a template; missing values become empty. Null for a null template. */
    public static String render(String template, Object context, Map<String, Object> answers) {
        if (template == null) return null;
        Matcher matcher = PLACEHOLDER.matcher(template);
        StringBuilder out = new StringBuilder();
        while (matcher.find()) {
            Object value = resolve(context, answers, matcher.group(1));
            matcher.appendReplacement(out, Matcher.quoteReplacement(format(value, matcher.group(2))));
        }
        matcher.appendTail(out);
        return out.toString().trim();
    }

    /** Every format named in a template, to check them when a plugin is saved. */
    static List<String> formatsIn(String template) {
        if (template == null) return List.of();
        List<String> formats = new ArrayList<>();
        Matcher matcher = PLACEHOLDER.matcher(template);
        while (matcher.find()) {
            if (matcher.group(2) != null) formats.add(matcher.group(2));
        }
        return formats;
    }

    static String format(Object value, String format) {
        if (value == null) return "";
        if (format == null) return value instanceof Double number && number == Math.rint(number) ? String.valueOf(number.longValue()) : String.valueOf(value);
        return switch (format) {
            case "number" -> number(value).map(PluginTemplates::grouped).orElse(String.valueOf(value));
            case "bytes" -> number(value).map(PluginTemplates::bytes).orElse(String.valueOf(value));
            case "percent" -> number(value).map(number -> grouped(number) + "%").orElse(String.valueOf(value));
            case "date" -> time(value).map(time -> time.toLocalDate().toString()).orElse(String.valueOf(value));
            case "datetime" -> time(value).map(time -> time.toLocalDate() + " " + time.toLocalTime().withSecond(0).withNano(0)).orElse(String.valueOf(value));
            case "duration" -> number(value).map(seconds -> duration(seconds.longValue())).orElse(String.valueOf(value));
            case "upper" -> String.valueOf(value).toUpperCase(Locale.ROOT);
            case "lower" -> String.valueOf(value).toLowerCase(Locale.ROOT);
            default -> String.valueOf(value);
        };
    }

    private static Optional<Double> number(Object value) {
        if (value instanceof Number number) return Optional.of(number.doubleValue());
        try {
            return Optional.of(Double.parseDouble(String.valueOf(value).trim()));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    private static String grouped(double value) {
        BigDecimal rounded = BigDecimal.valueOf(value).setScale(2, java.math.RoundingMode.HALF_UP).stripTrailingZeros();
        return String.format(Locale.ENGLISH, rounded.scale() > 0 ? "%,." + rounded.scale() + "f" : "%,.0f", rounded);
    }

    private static String bytes(double value) {
        String[] units = {"B", "KB", "MB", "GB", "TB", "PB"};
        int unit = 0;
        while (Math.abs(value) >= 1024 && unit < units.length - 1) {
            value /= 1024;
            unit++;
        }
        return (unit == 0 ? String.valueOf((long) value) : String.format(Locale.ENGLISH, "%.1f", value)) + " " + units[unit];
    }

    private static String duration(long seconds) {
        long days = seconds / 86400, hours = seconds % 86400 / 3600, minutes = seconds % 3600 / 60;
        if (days > 0) return days + " d " + hours + " h";
        if (hours > 0) return hours + " h " + minutes + " min";
        if (minutes > 0) return minutes + " min";
        return seconds + " s";
    }

    /** An ISO time, or seconds (or milliseconds) since 1970. */
    private static Optional<OffsetDateTime> time(Object value) {
        Optional<Double> number = number(value);
        if (number.isPresent()) {
            double epoch = number.get();
            Instant instant = epoch > 1e12 ? Instant.ofEpochMilli((long) epoch) : Instant.ofEpochSecond((long) epoch);
            return Optional.of(instant.atOffset(ZoneOffset.UTC));
        }
        try {
            return Optional.of(OffsetDateTime.parse(String.valueOf(value)));
        } catch (DateTimeParseException e) {
            try {
                return Optional.of(java.time.LocalDate.parse(String.valueOf(value).substring(0, Math.min(10, String.valueOf(value).length()))).atStartOfDay().atOffset(ZoneOffset.UTC));
            } catch (DateTimeParseException | StringIndexOutOfBoundsException ignored) {
                return Optional.empty();
            }
        }
    }

    /** Whether an item meets a condition. A missing condition is always met. */
    public static boolean test(Condition condition, Object item, Map<String, Object> answers) {
        if (condition == null) return true;
        Object value = resolve(item, answers, condition.field());
        if (condition.exists() != null) {
            boolean present = value != null && !"".equals(value);
            return condition.exists() == present;
        }
        if (condition.equals() != null) return same(value, condition.equals());
        if (condition.notEquals() != null) return !same(value, condition.notEquals());
        if (condition.in() != null) return condition.in().stream().anyMatch(option -> same(value, option));
        if (condition.above() != null) return number(value).map(number -> number > condition.above()).orElse(false);
        if (condition.below() != null) return number(value).map(number -> number < condition.below()).orElse(false);
        return true;
    }

    /** Equal as numbers when both are numbers, else as text: 1 equals 1.0 and true equals "true". */
    static boolean same(Object value, Object expected) {
        if (value == null) return expected == null;
        Optional<Double> left = number(value);
        Optional<Double> right = number(expected);
        if (left.isPresent() && right.isPresent() && !(value instanceof Boolean)) return left.get().equals(right.get());
        return String.valueOf(value).equalsIgnoreCase(String.valueOf(expected));
    }
}
