package com.example.backend.application.service.secrets;

import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import com.example.backend.domain.integrations.integration.IntegrationType;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.ParameterizedTypeReference;

import java.time.OffsetDateTime;
import java.time.ZonedDateTime;
import java.time.format.DateTimeParseException;
import java.util.*;

import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/** Services whose API keys can read their own expiry. */
@Configuration
public class ServiceKeyExpiryReaders {
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };

    /**
     * Homebox lists the account's API keys with "expiresAt", but not which one made the request. The key that made
     * it was used last, because the request itself marks it used.
     */
    @Bean
    CredentialExpiryReader homeboxKeyExpiry(IntegrationHttpClientFactory httpClients) {
        return new CredentialExpiryReader() {
            public IntegrationType type() {
                return IntegrationType.HOMEBOX;
            }

            public Optional<ZonedDateTime> expiresAt(Integration integration) {
                List<Map<String, Object>> keys = ApiResponses.guarded("Homebox", () -> httpClients.getRestClientBuilder(integration).build()
                        .get().uri("/api/v1/users/self/api-keys").retrieve().body(LIST));
                return homeboxExpiry(keys == null ? List.of() : keys);
            }
        };
    }

    static Optional<ZonedDateTime> homeboxExpiry(List<Map<String, Object>> keys) {
        return keys.stream()
                .max(Comparator.comparing(key -> Objects.toString(key.get("lastUsedAt"), "")))
                .flatMap(key -> time(text(key, "expiresAt")));
    }

    /**
     * Headscale lists its API keys with their prefix and "expiration"; the integration's key starts with its prefix
     * ("hskey-api-ABC-…" is listed as "hskey-api-ABC-***", older keys as "ABC" for "ABC.secret").
     */
    @Bean
    CredentialExpiryReader headscaleKeyExpiry(IntegrationHttpClientFactory httpClients) {
        return new CredentialExpiryReader() {
            public IntegrationType type() {
                return IntegrationType.HEADSCALE;
            }

            public Optional<ZonedDateTime> expiresAt(Integration integration) {
                Map<String, Object> answer = ApiResponses.getObject("Headscale", httpClients.getRestClientBuilder(integration).build(), "/api/v1/apikey");
                String token = httpClients.getCredential(integration, "token");
                return headscaleExpiry(children(answer, "apiKeys"), token);
            }
        };
    }

    static Optional<ZonedDateTime> headscaleExpiry(List<Map<String, Object>> keys, String token) {
        if (token == null) return Optional.empty();
        return keys.stream()
                .filter(key -> {
                    String prefix = Objects.toString(key.get("prefix"), "").replaceFirst("\\*+$", "");
                    return !prefix.isEmpty() && token.startsWith(prefix);
                })
                .findFirst()
                .flatMap(key -> time(text(key, "expiration")));
    }

    /** An ISO time; Go's zero time ("0001-01-01…") means "never". */
    static Optional<ZonedDateTime> time(String value) {
        if (value == null || value.isBlank() || value.startsWith("0001-")) return Optional.empty();
        try {
            return Optional.of(OffsetDateTime.parse(value).toZonedDateTime());
        } catch (DateTimeParseException e) {
            return Optional.empty();
        }
    }
}
