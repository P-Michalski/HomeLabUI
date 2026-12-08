package com.example.backend.application.service.releases;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;

/**
 * This installation's version, and the newest release published on GitHub. The check runs twice a day and only reads
 * the public release list; set homelab.releases.repository empty to turn it off.
 */
@Slf4j
@Service
public class ReleaseService {
    private final String version;
    private final String repository;
    private final String api;
    private final JsonMapper json;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).followRedirects(HttpClient.Redirect.NORMAL).build();
    private volatile Release latest;
    private volatile Instant checkedAt;

    /** A published release: its version, title, page, when it came out and its notes (Markdown). */
    public record Release(String version, String name, String url, Instant publishedAt, String notes) {
    }

    public record VersionInfo(String version, boolean release, Release latest, boolean updateAvailable, Instant checkedAt) {
    }

    public ReleaseService(@Value("${app.version:dev}") String version,
                          @Value("${homelab.releases.repository:P-Michalski/HomeLabUI}") String repository,
                          @Value("${homelab.releases.api:https://api.github.com}") String api,
                          JsonMapper json) {
        this.version = version == null || version.isBlank() ? "dev" : version.trim().replaceFirst("^v", "");
        this.repository = repository == null ? "" : repository.trim();
        this.api = api.replaceAll("/+$", "");
        this.json = json;
    }

    public VersionInfo info() {
        Optional<SemanticVersion> current = SemanticVersion.parse(version);
        Release newest = latest;
        boolean update = current.isPresent() && newest != null
                && SemanticVersion.parse(newest.version()).map(found -> found.compareTo(current.get()) > 0).orElse(false);
        return new VersionInfo(version, current.isPresent(), newest, update, checkedAt);
    }

    @Scheduled(fixedDelayString = "PT12H", initialDelayString = "PT1M")
    public void check() {
        if (repository.isEmpty()) return;
        try {
            HttpRequest request = HttpRequest.newBuilder(URI.create(api + "/repos/" + repository + "/releases/latest"))
                    .timeout(Duration.ofSeconds(20))
                    .header("Accept", "application/vnd.github+json")
                    .header("User-Agent", "HomeLabUI")
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            checkedAt = Instant.now();
            // 404: no release yet, or the repository is private.
            latest = response.statusCode() == 200 ? release(json.readTree(response.body())) : null;
        } catch (IOException | RuntimeException e) {
            log.debug("Checking for a new release failed: {}", e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    static Release release(JsonNode node) {
        String tag = node.path("tag_name").asString("");
        if (tag.isEmpty() || node.path("draft").asBoolean(false)) return null;
        String published = node.path("published_at").asString("");
        String notes = node.path("body").asString("");
        return new Release(tag.replaceFirst("^v", ""), node.path("name").asString(tag), node.path("html_url").asString(""),
                published.isEmpty() ? null : Instant.parse(published), notes.length() > 4000 ? notes.substring(0, 4000) : notes);
    }
}
