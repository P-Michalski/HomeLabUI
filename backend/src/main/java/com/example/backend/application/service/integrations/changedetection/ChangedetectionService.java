package com.example.backend.application.service.integrations.changedetection;

import com.example.backend.application.dto.integrations.changedetection.ChangedetectionDtos.Overview;
import com.example.backend.application.dto.integrations.changedetection.ChangedetectionDtos.Watch;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;

import java.util.Comparator;
import java.util.List;
import java.util.Map;

import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class ChangedetectionService {
    private static final String API = "/api/v1";

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path) {
        try {
            return ApiResponses.getObjectUnguarded(httpClients.getRestClientBuilder(integration).build(), API + path);
        } catch (HttpClientErrorException.Forbidden e) {
            // Changedetection.io answers 403 for a wrong API key.
            throw new IllegalStateException("Changedetection.io rejected the API key.");
        } catch (ResourceAccessException e) {
            throw new IllegalStateException("Cannot reach Changedetection.io.");
        }
    }

    public void testConnection(Integration integration) {
        object(integration, "/systeminfo");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/systeminfo"), getWatches(integration));
    }

    public List<Watch> getWatches(Integration integration) {
        return toWatches(object(integration, "/watch"));
    }

    static Overview toOverview(Map<String, Object> info, List<Watch> watches) {
        return new Overview(
                text(info, "version"),
                watches.size(),
                watches.stream().filter(Watch::unviewed).count(),
                watches.stream().filter(watch -> watch.error() != null).count(),
                watches.stream().filter(Watch::paused).count(),
                whole(info, "queue_size"),
                flag(info, "new_version_available")
        );
    }

    /** Sites that failed come first, then the most recent changes. */
    @SuppressWarnings("unchecked")
    static List<Watch> toWatches(Map<String, Object> watches) {
        return watches.values().stream()
                .map(watch -> (Map<String, Object>) watch)
                .map(watch -> {
                    long changed = whole(watch, "last_changed");
                    long checked = whole(watch, "last_checked");
                    return new Watch(nameOf(watch), text(watch, "url"), flag(watch, "paused"), changed > 0 && !flag(watch, "viewed"),
                            changed > 0 ? changed : null, checked > 0 ? checked : null, watch.get("last_error") instanceof String error && !error.isEmpty() ? error : null);
                })
                .sorted(Comparator.comparing((Watch watch) -> watch.error() == null)
                        .thenComparing(Watch::lastChanged, Comparator.nullsLast(Comparator.reverseOrder()))
                        .thenComparing(Watch::name))
                .toList();
    }

    private static String nameOf(Map<String, Object> watch) {
        if (watch.get("title") != null) {
            return text(watch, "title");
        }
        return watch.get("page_title") != null ? text(watch, "page_title") : text(watch, "url");
    }
}
