package com.example.backend.application.dto.integrations.widget.export;

import com.example.backend.domain.integrations.integration.IntegrationType;

import java.util.List;
import java.util.Set;

/**
 * A template offered in the new dashboard dialog: a built-in one, or one a user saved from a dashboard.
 *
 * @param custom whether a user saved it
 * @param mine   whether the current user saved it (and so may delete it)
 * @param shared whether every user sees it
 * @param owner  who saved it, for custom templates
 */
public record DashboardTemplateResponse(
        String id,
        String name,
        String description,
        String icon,
        int widgetCount,
        List<IntegrationType> requiredIntegrations,
        List<IntegrationType> missingIntegrations,
        boolean custom,
        boolean mine,
        boolean shared,
        String owner
) {
    public static DashboardTemplateResponse builtIn(DashboardTemplate template, Set<IntegrationType> available) {
        return of(template, available, false, false, true, null);
    }

    public static DashboardTemplateResponse of(DashboardTemplate template, Set<IntegrationType> available,
                                               boolean custom, boolean mine, boolean shared, String owner) {
        return new DashboardTemplateResponse(
                template.id(),
                template.name(),
                template.description(),
                template.icon(),
                template.widgets().size(),
                template.requiredIntegrations(),
                template.requiredIntegrations().stream().filter(type -> !available.contains(type)).toList(),
                custom, mine, shared, owner);
    }
}
