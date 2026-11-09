package com.example.backend.application.service.integrations;

import com.example.backend.application.dto.integrations.widget.export.DashboardTemplate;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

/**
 * Ready-made dashboards offered to every user. To add one, put another JSON file in
 * {@code resources/dashboard-templates}. Invalid files stop the application from starting.
 */
@Component
public class DashboardTemplateCatalog {
    private static final String TEMPLATE_FILES = "classpath:dashboard-templates/*.json";

    private final List<DashboardTemplate> templates;

    public DashboardTemplateCatalog(JsonMapper jsonMapper) {
        List<DashboardTemplate> loaded = new ArrayList<>();
        try {
            for (Resource file : new PathMatchingResourcePatternResolver().getResources(TEMPLATE_FILES)) {
                try (InputStream content = file.getInputStream()) {
                    loaded.add(jsonMapper.readValue(content, DashboardTemplate.class));
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Could not read the dashboard templates", e);
        }

        loaded.sort(Comparator.comparing(DashboardTemplate::name));
        this.templates = List.copyOf(loaded);
    }

    public List<DashboardTemplate> getTemplates() {
        return templates;
    }

    public Optional<DashboardTemplate> findById(String id) {
        return templates.stream().filter(template -> template.id().equals(id)).findFirst();
    }
}
