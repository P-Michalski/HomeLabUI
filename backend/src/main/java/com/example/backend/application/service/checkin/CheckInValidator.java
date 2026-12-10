package com.example.backend.application.service.checkin;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Checks a dog and a room before they are saved: every id must exist in the catalog, every number must be in
 * range, and rewards must have been unlocked. Anything else is refused with a reason (400), so what is stored is
 * always something the app can draw.
 */
@Component
public class CheckInValidator {
    private static final Pattern HEX = Pattern.compile("^#[0-9a-fA-F]{6}$");
    private static final int MAX_NAME = 24;
    private static final int MAX_DECORATIONS = 40;
    private static final Set<String> COMPANION_KEYS = Set.of("v", "style", "name", "breed", "coat", "look", "colors",
            "collar", "neckwear", "tag", "toy", "gear", "mode", "toySize");
    /** Where the dog lives: always in the widget, always walking the bottom of the screen, or in the widget while it is in view. */
    private static final Set<String> MODES = Set.of("widget", "bar", "mixed");
    /** How big the toy is next to the dog. */
    private static final List<String> TOY_SIZES = List.of("small", "medium", "large");
    private static final Set<String> LOOK_STYLES = Set.of("ears", "tail", "coat");

    private final CheckInCatalog catalog;

    public CheckInValidator(CheckInCatalog catalog) {
        this.catalog = catalog;
    }

    /** Returns the dog as it will be stored. */
    public Map<String, Object> companion(Map<String, Object> raw, Set<String> unlocked) {
        if (raw == null) throw invalid("The dog's settings are missing.");
        CheckInCatalog.Data data = catalog.data();
        Map<String, Object> out = new LinkedHashMap<>();
        for (String key : raw.keySet()) {
            // Unlocks already shown are kept apart now; older apps still send them.
            if (!COMPANION_KEYS.contains(key) && !key.equals("seen")) throw invalid("Unknown setting: " + key);
        }
        out.put("v", 1);
        if (raw.get("style") != null) out.put("style", oneOf(raw.get("style"), data.styles(), "style"));

        Object name = raw.get("name");
        if (!(name instanceof String text) || text.isBlank() || text.trim().length() > MAX_NAME) {
            throw invalid("The dog needs a name of 1 to " + MAX_NAME + " characters.");
        }
        out.put("name", text.trim());

        String breed = string(raw.get("breed"), "breed");
        List<String> coats = data.breeds().get(breed);
        if (coats == null) throw invalid("Unknown breed: " + breed);
        out.put("breed", breed);
        String coat = string(raw.get("coat"), "coat");
        if (!coats.contains(coat)) throw invalid("Unknown coat for " + breed + ": " + coat);
        out.put("coat", coat);

        out.put("look", look(map(raw.getOrDefault("look", Map.of()), "look")));
        out.put("colors", colors(map(raw.getOrDefault("colors", Map.of()), "colors")));

        Object collar = raw.get("collar");
        if (collar != null) color(collar, "collar");
        out.put("collar", collar);
        if (raw.get("neckwear") != null) out.put("neckwear", oneOf(raw.get("neckwear"), data.neckwear(), "neckwear"));
        if (raw.get("mode") != null) out.put("mode", oneOf(raw.get("mode"), List.copyOf(MODES), "mode"));
        if (raw.get("toySize") != null) out.put("toySize", oneOf(raw.get("toySize"), TOY_SIZES, "toySize"));
        if (raw.get("tag") != null) {
            if (!(raw.get("tag") instanceof Boolean tag)) throw invalid("tag must be true or false.");
            out.put("tag", tag);
        }

        String toy = string(raw.getOrDefault("toy", "vial"), "toy");
        if (!data.toys().free().contains(toy) && !data.toys().reward().contains(toy)) throw invalid("Unknown toy: " + toy);
        requireUnlocked(toy, unlocked);
        out.put("toy", toy);

        Map<String, Object> gear = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : map(raw.getOrDefault("gear", Map.of()), "gear").entrySet()) {
            String id = string(entry.getValue(), "gear");
            String slot = data.accessories().get(id);
            if (slot == null) throw invalid("Unknown accessory: " + id);
            if (!slot.equals(entry.getKey())) throw invalid(id + " is not worn on the " + entry.getKey());
            requireUnlocked(id, unlocked);
            gear.put(slot, id);
        }
        out.put("gear", gear);
        return out;
    }

    private Map<String, Object> look(Map<String, Object> look) {
        CheckInCatalog.Data data = catalog.data();
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : look.entrySet()) {
            String key = entry.getKey();
            if (LOOK_STYLES.contains(key)) {
                List<String> allowed = switch (key) {
                    case "ears" -> data.earStyles();
                    case "tail" -> data.tailStyles();
                    default -> data.coatTypes();
                };
                out.put(key, oneOf(entry.getValue(), allowed, key));
                continue;
            }
            List<Double> range = data.sliders().get(key);
            if (range == null) throw invalid("Unknown look setting: " + key);
            out.put(key, number(entry.getValue(), range.get(0), range.get(1), key));
        }
        return out;
    }

    private Map<String, Object> colors(Map<String, Object> colors) {
        CheckInCatalog.Data data = catalog.data();
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : colors.entrySet()) {
            switch (entry.getKey()) {
                case "base", "nose", "eye" -> out.put(entry.getKey(), color(entry.getValue(), entry.getKey()));
                case "markings" -> {
                    Map<String, Object> markings = new LinkedHashMap<>();
                    for (Map.Entry<String, Object> m : map(entry.getValue(), "markings").entrySet()) {
                        if (!data.markings().contains(m.getKey())) throw invalid("Unknown marking: " + m.getKey());
                        markings.put(m.getKey(), m.getValue() == null ? null : color(m.getValue(), m.getKey()));
                    }
                    out.put("markings", markings);
                }
                case "markingSizes" -> {
                    Map<String, Object> sizes = new LinkedHashMap<>();
                    for (Map.Entry<String, Object> m : map(entry.getValue(), "markingSizes").entrySet()) {
                        if (!data.markings().contains(m.getKey())) throw invalid("Unknown marking: " + m.getKey());
                        sizes.put(m.getKey(), number(m.getValue(), 0.4, 1.8, m.getKey()));
                    }
                    out.put("markingSizes", sizes);
                }
                case "pattern" -> {
                    if (entry.getValue() == null) {
                        out.put("pattern", null);
                        break;
                    }
                    Map<String, Object> pattern = map(entry.getValue(), "pattern");
                    Map<String, Object> clean = new LinkedHashMap<>();
                    clean.put("type", oneOf(pattern.get("type"), data.patterns(), "pattern"));
                    clean.put("color", color(pattern.get("color"), "pattern colour"));
                    clean.put("density", number(pattern.get("density"), 0.3, 2.5, "pattern amount"));
                    clean.put("size", number(pattern.get("size"), 0.4, 2.5, "pattern size"));
                    out.put("pattern", clean);
                }
                default -> throw invalid("Unknown colour setting: " + entry.getKey());
            }
        }
        return out;
    }

    /** Returns the room as it will be stored. */
    public Map<String, Object> room(Map<String, Object> raw, Set<String> unlocked) {
        if (raw == null) throw invalid("The room is missing.");
        CheckInCatalog.Data data = catalog.data();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("floor", surface(raw.get("floor"), data.floors(), "floor", unlocked));
        out.put("wall", surface(raw.get("wall"), data.walls(), "wall", unlocked));

        Object rawDecorations = raw.getOrDefault("decorations", List.of());
        if (!(rawDecorations instanceof List<?> list)) throw invalid("decorations must be a list.");
        if (list.size() > MAX_DECORATIONS) throw invalid("A room holds at most " + MAX_DECORATIONS + " decorations.");
        List<Map<String, Object>> decorations = new ArrayList<>();
        for (Object item : list) {
            Map<String, Object> d = map(item, "decoration");
            String id = string(d.get("id"), "decoration");
            if (!data.decorations().free().contains(id) && !data.decorations().reward().contains(id)) {
                throw invalid("Unknown decoration: " + id);
            }
            requireUnlocked(id, unlocked);
            Map<String, Object> clean = new LinkedHashMap<>();
            clean.put("id", id);
            clean.put("x", number(d.get("x"), 0, 1, "x"));
            clean.put("y", number(d.get("y"), 0, 1, "y"));
            clean.put("s", number(d.get("s"), 0.4, 2.5, "size"));
            if (d.get("flip") != null) {
                if (!(d.get("flip") instanceof Boolean flip)) throw invalid("flip must be true or false.");
                clean.put("flip", flip);
            }
            decorations.add(clean);
        }
        out.put("decorations", decorations);

        Map<String, Object> bowls = map(raw.get("bowls"), "bowls");
        String style = oneOf(bowls.get("style"), concat(data.bowls()), "bowls");
        requireUnlocked(style, unlocked);
        Map<String, Object> cleanBowls = new LinkedHashMap<>();
        cleanBowls.put("style", style);
        cleanBowls.put("food", number(bowls.get("food"), 0, 1, "food bowl"));
        cleanBowls.put("water", number(bowls.get("water"), 0, 1, "water bowl"));
        out.put("bowls", cleanBowls);
        return out;
    }

    private Map<String, Object> surface(Object raw, CheckInCatalog.Split options, String what, Set<String> unlocked) {
        Map<String, Object> surface = map(raw, what);
        String style = oneOf(surface.get("style"), concat(options), what);
        requireUnlocked(style, unlocked);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("style", style);
        out.put("color", color(surface.get("color"), what + " colour"));
        return out;
    }

    private void requireUnlocked(String id, Set<String> unlocked) {
        if (catalog.allRewards().contains(id) && !unlocked.contains(id)) {
            throw invalid(id + " is locked: reach its achievement first.");
        }
    }

    /* ---------- small checks ---------- */

    private static List<String> concat(CheckInCatalog.Split split) {
        List<String> all = new ArrayList<>(split.free());
        all.addAll(split.reward());
        return all;
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> map(Object value, String what) {
        if (!(value instanceof Map<?, ?> m)) throw invalid(what + " must be an object.");
        return (Map<String, Object>) m;
    }

    private static String string(Object value, String what) {
        if (!(value instanceof String text) || text.isBlank()) throw invalid(what + " is missing.");
        return text;
    }

    private static String oneOf(Object value, List<String> allowed, String what) {
        String text = string(value, what);
        if (!allowed.contains(text)) throw invalid("Unknown " + what + ": " + text);
        return text;
    }

    private static String color(Object value, String what) {
        if (!(value instanceof String text) || !HEX.matcher(text).matches()) throw invalid(what + " must be a colour like #a1b2c3.");
        return text.toLowerCase();
    }

    private static double number(Object value, double min, double max, String what) {
        if (!(value instanceof Number n) || Double.isNaN(n.doubleValue()) || n.doubleValue() < min - 1e-9 || n.doubleValue() > max + 1e-9) {
            throw invalid(what + " must be between " + min + " and " + max + ".");
        }
        return n.doubleValue();
    }

    private static IllegalStateException invalid(String message) {
        return new IllegalStateException(message);
    }
}
