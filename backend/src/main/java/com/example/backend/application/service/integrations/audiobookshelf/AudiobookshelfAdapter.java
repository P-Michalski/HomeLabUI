package com.example.backend.application.service.integrations.audiobookshelf;

import com.example.backend.application.service.integrations.core.IntegrationAdapter;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import com.example.backend.domain.integrations.widget.DashboardWidget;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.Map;

@Component
@RequiredArgsConstructor
public class AudiobookshelfAdapter implements IntegrationAdapter {
    private final AudiobookshelfService audiobookshelfService;

    @Override
    public IntegrationType getSupportedType() {
        return IntegrationType.AUDIOBOOKSHELF;
    }

    @Override
    public Object getWidgetData(DashboardWidget widget, Integration integration) {
        return switch (widget.getType()) {
            case AUDIOBOOKSHELF_OVERVIEW -> audiobookshelfService.getOverview(integration);
            case AUDIOBOOKSHELF_LIBRARIES -> audiobookshelfService.getLibraries(integration);
            case AUDIOBOOKSHELF_RECENTLY_ADDED -> audiobookshelfService.getRecentlyAdded(integration);
            case AUDIOBOOKSHELF_LISTENING -> audiobookshelfService.getListening(integration);
            default -> throw new IllegalArgumentException("Unsupported widget type");
        };
    }

    @Override
    public void executeAction(DashboardWidget widget, Integration integration, String action, Map<String, Object> params) {
        throw new IllegalStateException("Unsupported action: " + action);
    }

    @Override
    public void testConnection(Integration integration) {
        audiobookshelfService.testConnection(integration);
    }
}
