package com.example.backend.application.dto.integrations.widget;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/** Widget Studio's library: drafts and shared designs. */
public final class WidgetDesignDtos {
    private WidgetDesignDtos() {
    }

    /** A design to save; settings are the widget's settings as the studio writes them. */
    public record WidgetDesignRequest(
            @NotNull @Size(min = 1, max = 80) String name,
            @Size(max = 300) String description,
            boolean shared,
            int width,
            int height,
            @NotNull Map<String, Object> settings) {
    }

    /** A design in the list: without settings, which are fetched when the design is opened. */
    public record WidgetDesignSummary(UUID id, String name, String description, boolean shared, boolean mine,
                                      String ownerName, int width, int height, int elements, int sources,
                                      Instant updatedAt) {
    }

    public record WidgetDesignResponse(UUID id, String name, String description, boolean shared, boolean mine,
                                       String ownerName, int width, int height, Map<String, Object> settings,
                                       Instant updatedAt) {
    }
}
