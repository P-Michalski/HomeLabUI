package com.example.backend.application.service.integrations.adguard;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpHeaders;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;

/**
 * Looks up the latest AdGuard Home release for installs that have their own update check
 * turned off, using the same version feed AdGuard Home uses for its own updates.
 */
@Slf4j
@Service
public class AdGuardReleaseService {
    private static final Duration CACHE_DURATION = Duration.ofHours(1);
    private static final Duration RETRY_AFTER_FAILURE = Duration.ofMinutes(5);
    private static final Duration TIMEOUT = Duration.ofSeconds(5);

    private final RestClient restClient = RestClient.builder()
            .baseUrl("https://static.adtidy.org")
            .requestFactory(createRequestFactory())
            .defaultHeader(HttpHeaders.USER_AGENT, "HomeLabUI")
            .build();

    private String latestVersion;
    private Instant nextCheckAt = Instant.MIN;

    private static JdkClientHttpRequestFactory createRequestFactory() {
        HttpClient httpClient = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();
        JdkClientHttpRequestFactory requestFactory = new JdkClientHttpRequestFactory(httpClient);
        requestFactory.setReadTimeout(TIMEOUT);
        return requestFactory;
    }

    /** Returns the latest known release, or null when it has never been fetched successfully. */
    public synchronized String getLatestVersion() {
        if (Instant.now().isBefore(nextCheckAt)) {
            return latestVersion;
        }

        try {
            Map<?, ?> release = restClient.get()
                    .uri("/adguardhome/release/version.json")
                    .retrieve()
                    .body(Map.class);

            if (release != null && release.get("version") instanceof String version) {
                latestVersion = version;
                nextCheckAt = Instant.now().plus(CACHE_DURATION);
                return latestVersion;
            }
            log.warn("The AdGuard Home version feed returned no version");
        } catch (RestClientException e) {
            log.warn("Could not check the latest AdGuard Home release: {}", e.getMessage());
        }

        nextCheckAt = Instant.now().plus(RETRY_AFTER_FAILURE);
        return latestVersion;
    }
}
