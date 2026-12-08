package com.example.backend.application.service.agents.vulnerabilities;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;

/**
 * OSV.dev, the open vulnerability database (https://google.github.io/osv.dev/api/). Only package names and versions are
 * sent, nothing about the host.
 */
@Component
public class OsvClient {
    /** OSV takes up to 1000 queries in one batch. */
    static final int BATCH = 1000;

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    private final JsonMapper json;
    private final String base;

    public OsvClient(JsonMapper json, @Value("${homelab.agent.vulnerabilities.osv-url:https://api.osv.dev}") String base) {
        this.json = json;
        this.base = base.replaceAll("/+$", "");
    }

    public record Query(String name, String version) {
    }

    /** Which of the packages OSV knows any vulnerability for, by their index in the list. */
    public Set<Integer> affected(String ecosystem, List<Query> queries) {
        Set<Integer> affected = new HashSet<>();
        for (int start = 0; start < queries.size(); start += BATCH) {
            List<Query> chunk = queries.subList(start, Math.min(queries.size(), start + BATCH));
            List<Map<String, Object>> body = chunk.stream()
                    .map(query -> Map.<String, Object>of("package", Map.of("name", query.name(), "ecosystem", ecosystem), "version", query.version()))
                    .toList();
            JsonNode results = post("/v1/querybatch", Map.of("queries", body)).path("results");
            for (int i = 0; i < chunk.size(); i++) {
                if (!results.path(i).path("vulns").isEmpty()) affected.add(start + i);
            }
        }
        return affected;
    }

    /** Every vulnerability record of one package version, following OSV's pages. */
    public List<JsonNode> vulnerabilities(String ecosystem, Query query) {
        List<JsonNode> all = new ArrayList<>();
        String page = null;
        do {
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("package", Map.of("name", query.name(), "ecosystem", ecosystem));
            body.put("version", query.version());
            if (page != null) body.put("page_token", page);
            JsonNode answer = post("/v1/query", body);
            answer.path("vulns").forEach(all::add);
            page = answer.path("next_page_token").asString("");
        } while (!page.isEmpty() && all.size() < 5000);
        return all;
    }

    private JsonNode post(String path, Object body) {
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(base + path))
                    .timeout(Duration.ofSeconds(60))
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                throw new IllegalStateException("OSV.dev answered " + response.statusCode() + " for " + path);
            }
            return json.readTree(response.body());
        } catch (IOException e) {
            throw new IllegalStateException("OSV.dev cannot be reached: " + e.getMessage(), e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Interrupted while asking OSV.dev.", e);
        }
    }
}
