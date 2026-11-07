package com.example.backend.application.service.integrations.core;

import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpMethod;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.util.Map;

@Service
@RequiredArgsConstructor
public class CustomProxyService {

    private final IntegrationHttpClientFactory httpClientFactory;

    public Object fetchWidgetData(Integration integration, String endpoint) {
        RestClient client = httpClientFactory.getRestClientBuilder(integration).build();

        return client.get()
                .uri(endpoint)
                .retrieve()
                .body(Object.class);
    }

    public void executeWidgetAction(Integration integration, String endpoint, String httpMethod, Map<String, Object> payload) {
        RestClient client = httpClientFactory.getRestClientBuilder(integration).build();

        RestClient.RequestBodySpec request = client.method(HttpMethod.valueOf(httpMethod.toUpperCase()))
                .uri(endpoint);

        if (payload != null && !payload.isEmpty()) {
            request.body(payload);
        }

        request.retrieve().toBodilessEntity();
    }
}