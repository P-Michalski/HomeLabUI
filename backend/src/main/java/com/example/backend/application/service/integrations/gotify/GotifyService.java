package com.example.backend.application.service.integrations.gotify;

import com.example.backend.application.dto.integrations.gotify.GotifyDtos.Application;
import com.example.backend.application.dto.integrations.gotify.GotifyDtos.Message;
import com.example.backend.application.dto.integrations.gotify.GotifyDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.epochSeconds;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class GotifyService {
    private static final String SERVICE_NAME = "Gotify";
    private static final int MESSAGE_LIMIT = 100;
    /** Gotify's own clients treat this priority and above as urgent. */
    private static final long HIGH_PRIORITY = 8;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), path, variables);
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), path);
    }

    private List<Map<String, Object>> rawMessages(Integration integration) {
        return children(object(integration, "/message?limit={limit}", MESSAGE_LIMIT), "messages");
    }

    /** Health and version answer without a login, so the test reads something that needs one. */
    public void testConnection(Integration integration) {
        object(integration, "/current/user");
    }

    public Overview getOverview(Integration integration) {
        List<Map<String, Object>> messages = rawMessages(integration);
        return new Overview(
                text(object(integration, "/version"), "version"),
                text(object(integration, "/health"), "health"),
                list(integration, "/application").size(),
                list(integration, "/client").size(),
                messages.size(),
                messages.stream().filter(message -> whole(message, "priority") >= HIGH_PRIORITY).count()
        );
    }

    public List<Application> getApplications(Integration integration) {
        return toApplications(list(integration, "/application"), rawMessages(integration));
    }

    public List<Message> getMessages(Integration integration) {
        return toMessages(rawMessages(integration), list(integration, "/application"));
    }

    /** The most recently used applications come first. */
    static List<Application> toApplications(List<Map<String, Object>> applications, List<Map<String, Object>> messages) {
        Map<Long, Long> counts = messages.stream().collect(Collectors.groupingBy(message -> whole(message, "appid"), Collectors.counting()));
        return applications.stream()
                .map(application -> new Application(text(application, "name"), text(application, "description"), counts.getOrDefault(whole(application, "id"), 0L), epochSeconds(text(application, "lastUsed"))))
                .sorted(Comparator.comparing(Application::lastUsed, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    static List<Message> toMessages(List<Map<String, Object>> messages, List<Map<String, Object>> applications) {
        Map<Long, String> names = applications.stream().collect(Collectors.toMap(application -> whole(application, "id"), application -> String.valueOf(text(application, "name")), (a, b) -> a));
        return messages.stream()
                .map(message -> new Message(names.get(whole(message, "appid")), text(message, "title"), text(message, "message"), whole(message, "priority"), epochSeconds(text(message, "date"))))
                .toList();
    }
}
