package com.example.backend.application.service.integrations.core;

import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Map;

@Service
@RequiredArgsConstructor
public class CustomProxyService {

    private final IntegrationHttpClientFactory httpClientFactory;

    public void testConnection(Integration integration) {
        httpClientFactory.getRestClientBuilder(integration).build()
                .get()
                .uri("/")
                .retrieve()
                // An API may have nothing at its root, which still proves that the server answered.
                .onStatus(
                        status -> status.isSameCodeAs(HttpStatus.NOT_FOUND) || status.isSameCodeAs(HttpStatus.METHOD_NOT_ALLOWED),
                        (request, response) -> {
                        }
                )
                .toBodilessEntity();
    }

    public Object fetchWidgetData(Integration integration, String endpoint) {
        requireRelativeEndpoint(endpoint);
        RestClient client = httpClientFactory.getRestClientBuilder(integration).build();

        return client.get()
                .uri(endpoint)
                .retrieve()
                .body(Object.class);
    }

    public void executeWidgetAction(Integration integration, String endpoint, String httpMethod, Map<String, Object> payload) {
        requireRelativeEndpoint(endpoint);
        RestClient client = httpClientFactory.getRestClientBuilder(integration).build();

        RestClient.RequestBodySpec request = client.method(HttpMethod.valueOf(httpMethod.toUpperCase()))
                .uri(endpoint);

        if (payload != null && !payload.isEmpty()) {
            request.body(payload);
        }

        request.retrieve().toBodilessEntity();
    }

    /** Requests carry the integration's credentials, so they must stay on the integration's own server. */
    private static void requireRelativeEndpoint(String endpoint) {
        if (endpoint == null || !endpoint.startsWith("/") || endpoint.startsWith("//") || endpoint.contains("\\")) {
            throw new IllegalStateException("The endpoint must be a path starting with a single slash.");
        }
    }
}
