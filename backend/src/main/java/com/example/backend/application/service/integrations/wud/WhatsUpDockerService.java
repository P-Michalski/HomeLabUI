package com.example.backend.application.service.integrations.wud;

import com.example.backend.application.dto.integrations.wud.WhatsUpDockerDtos.Container;
import com.example.backend.application.dto.integrations.wud.WhatsUpDockerDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

@Service
@RequiredArgsConstructor
public class WhatsUpDockerService {
    private static final String SERVICE_NAME = "What's Up Docker";
    private static final String API = "/api";

    private final IntegrationHttpClientFactory httpClients;

    private List<Map<String, Object>> list(Integration integration, String path) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + path);
    }

    /** The application endpoint answers without a login, so the test reads something that needs one. */
    public void testConnection(Integration integration) {
        list(integration, "/watchers");
    }

    public Overview getOverview(Integration integration) {
        String version = text(ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), API + "/app"), "version");
        return toOverview(version, getContainers(integration), list(integration, "/watchers").size(), list(integration, "/triggers").size());
    }

    public List<Container> getContainers(Integration integration) {
        return toContainers(list(integration, "/containers"));
    }

    static Overview toOverview(String version, List<Container> containers, long watchers, long triggers) {
        return new Overview(
                version,
                containers.size(),
                containers.stream().filter(container -> "running".equals(container.status())).count(),
                containers.stream().filter(Container::updateAvailable).count(),
                watchers,
                triggers
        );
    }

    /** Containers with an update come first. */
    static List<Container> toContainers(List<Map<String, Object>> containers) {
        return containers.stream()
                .map(container -> {
                    Map<String, Object> image = child(container, "image");
                    Map<String, Object> update = child(container, "updateKind");
                    return new Container(
                            text(container, "displayName") != null ? text(container, "displayName") : text(container, "name"),
                            text(image, "name"),
                            text(container, "status"),
                            text(child(image, "tag"), "value"),
                            flag(container, "updateAvailable"),
                            text(update, "kind"),
                            text(update, "remoteValue"),
                            text(update, "semverDiff"),
                            text(container, "stack"),
                            text(child(container, "error"), "message")
                    );
                })
                .sorted(Comparator.comparing((Container container) -> !container.updateAvailable()).thenComparing(Container::name))
                .toList();
    }
}
