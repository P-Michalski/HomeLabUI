package com.example.backend.application.service.checkin;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Everything a dog and its room can be made of, and the achievements that unlock rewards. Generated from the
 * frontend's own lists (frontend/scripts/check-in-catalog.mjs), so both sides know the same ids.
 */
@Component
public class CheckInCatalog {

    public record Split(List<String> free, List<String> reward) {
    }

    public record RewardDef(String type, String id) {
    }

    public record AchievementDef(String id, String kind, int threshold, List<RewardDef> rewards) {
    }

    public record Data(
            Map<String, List<String>> breeds,
            List<String> earStyles,
            List<String> tailStyles,
            List<String> coatTypes,
            List<String> markings,
            List<String> patterns,
            List<String> neckwear,
            List<String> styles,
            Map<String, List<Double>> sliders,
            Split toys,
            Map<String, String> accessories,
            Split floors,
            Split walls,
            Split decorations,
            Split bowls,
            Map<String, Double> bowlRates,
            List<AchievementDef> achievements
    ) {
    }

    private final Data data;

    public CheckInCatalog() {
        this(new ClassPathResource("check-in/catalog.json"));
    }

    CheckInCatalog(ClassPathResource resource) {
        try (InputStream in = resource.getInputStream()) {
            this.data = JsonMapper.builder().build().readValue(in, Data.class);
        } catch (IOException e) {
            throw new UncheckedIOException("Could not read the check-in catalog", e);
        }
    }

    public Data data() {
        return data;
    }

    /** Every reward id any achievement can unlock. */
    public Set<String> allRewards() {
        return data.achievements().stream().flatMap(a -> a.rewards().stream()).map(RewardDef::id)
                .collect(Collectors.toCollection(LinkedHashSet::new));
    }

    /** Ids that may be used without unlocking anything. */
    public Set<String> freeItems() {
        Set<String> free = new HashSet<>();
        for (Split split : List.of(data.toys(), data.floors(), data.walls(), data.decorations(), data.bowls())) {
            free.addAll(split.free());
        }
        return free;
    }

    public List<AchievementDef> achievements() {
        return data.achievements();
    }
}
