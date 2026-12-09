package com.example.backend.application.service.integrations.core;

import com.example.backend.domain.integrations.integration.Integration;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CustomProxyServiceTest {
    private HttpServer server;
    private final List<String> seen = new ArrayList<>();
    private CustomProxyService proxy;
    private final Integration integration = new Integration();

    @BeforeEach
    void start() throws IOException {
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            String body = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            seen.add(exchange.getRequestMethod() + " " + exchange.getRequestURI() + (body.isEmpty() ? "" : " " + body));
            String path = exchange.getRequestURI().getPath();
            int status = 200;
            String answer = "{\"ok\":true,\"path\":\"" + path + "\"}";
            if (path.equals("/broken")) {
                status = 500;
                answer = "{\"message\":\"disk full\"}";
            } else if (path.equals("/html")) {
                status = 404;
                answer = "<html>nope</html>";
            }
            byte[] bytes = answer.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", answer.startsWith("{") ? "application/json" : "text/html");
            exchange.sendResponseHeaders(status, bytes.length);
            exchange.getResponseBody().write(bytes);
            exchange.close();
        });
        server.start();
        IntegrationHttpClientFactory factory = mock(IntegrationHttpClientFactory.class);
        String base = "http://127.0.0.1:" + server.getAddress().getPort();
        when(factory.getRestClientBuilder(any(Integration.class))).thenAnswer(invocation -> RestClient.builder().baseUrl(base));
        proxy = new CustomProxyService(factory, JsonMapper.builder().build());
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    @Test
    void readsEverySourceAndKeepsTheErrorsOfThoseThatFail() {
        Map<String, Object> answer = proxy.fetchSources(integration, List.of(
                new CustomDataSource("main", "/status", "GET", null),
                new CustomDataSource("search", "/search", "POST", Map.of("q", "vm")),
                new CustomDataSource("bad", "/broken", "GET", null)));

        assertEquals(1, answer.get("$multi"));
        Map<?, ?> sources = (Map<?, ?>) answer.get("sources");
        assertEquals("/status", ((Map<?, ?>) sources.get("main")).get("path"));
        assertEquals("/search", ((Map<?, ?>) sources.get("search")).get("path"));
        assertFalse(sources.containsKey("bad"));
        assertTrue(String.valueOf(((Map<?, ?>) answer.get("errors")).get("bad")).startsWith("HTTP 500"));
        assertTrue(seen.contains("POST /search {\"q\":\"vm\"}"), seen.toString());
    }

    @Test
    void throwsWhenEverySourceFails() {
        assertThrows(RuntimeException.class, () -> proxy.fetchSources(integration, List.of(new CustomDataSource("bad", "/broken", "GET", null))));
    }

    @Test
    void theStudioTestAnswersWithStatusAndReasonInsteadOfThrowing() {
        CustomRequestResult ok = proxy.request(integration, "put", "/vms/1", Map.of("on", true));
        assertTrue(ok.ok());
        assertEquals(200, ok.status());
        assertEquals("/vms/1", ((Map<?, ?>) ok.data()).get("path"));

        CustomRequestResult failed = proxy.request(integration, "GET", "/broken", null);
        assertFalse(failed.ok());
        assertEquals(500, failed.status());
        assertEquals("HTTP 500: disk full", failed.error());

        CustomRequestResult html = proxy.request(integration, "GET", "/html", null);
        assertEquals(404, html.status());
        assertEquals("<html>nope</html>", html.data());
    }

    @Test
    void requestsNeverLeaveTheIntegrationsServer() {
        assertThrows(IllegalStateException.class, () -> proxy.request(integration, "GET", "https://evil.example/x", null));
        assertThrows(IllegalStateException.class, () -> proxy.request(integration, "GET", "//evil.example/x", null));
        assertThrows(IllegalArgumentException.class, () -> proxy.request(integration, "TRACE", "/x", null));
    }

    @Test
    void sourcesComeFromTheListOrTheOldSingleEndpoint() {
        assertEquals(List.of(new CustomDataSource("main", "/old", "GET", null)),
                CustomDataSource.of(Map.of("dataSource", Map.of("endpoint", "/old"))));
        List<CustomDataSource> listed = CustomDataSource.of(Map.of("dataSources", List.of(
                Map.of("id", "a", "endpoint", "/a"),
                Map.of("id", "b", "endpoint", "/b", "method", "post", "body", Map.of("x", 1)),
                Map.of("id", "c", "endpoint", "/c", "method", "DELETE"),
                Map.of("endpoint", "/no-id"))));
        assertEquals(3, listed.size());
        assertEquals("POST", listed.get(1).method());
        // Data is only read; anything but POST is read as GET.
        assertEquals("GET", listed.get(2).method());
        assertTrue(CustomDataSource.anyWrites(Map.of("dataSources", List.of(Map.of("id", "b", "endpoint", "/b", "method", "POST")))));
        assertFalse(CustomDataSource.anyWrites(Map.of("dataSource", Map.of("endpoint", "/old"))));
    }
}
