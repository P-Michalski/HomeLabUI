package com.example.backend.application.dto.integrations.widget;

import java.util.UUID;

/** A board as the navigation lists it. `icon` is a PrimeIcons name, or null for the first letter of the name. */
public record DashboardResponse(UUID id, String name, String icon) {
    public DashboardResponse(UUID id, String name) {
        this(id, name, null);
    }

}
