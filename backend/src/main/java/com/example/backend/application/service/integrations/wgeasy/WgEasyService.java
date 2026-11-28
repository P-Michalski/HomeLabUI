package com.example.backend.application.service.integrations.wgeasy;

import com.example.backend.application.dto.integrations.wgeasy.WgEasyDtos.Client;
import com.example.backend.application.dto.integrations.wgeasy.WgEasyDtos.Overview;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.integrations.core.SessionCache;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.regex.Pattern;

import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * wg-easy, the web interface for a WireGuard server: its clients (peers), whether they are connected, their traffic,
 * and turning a client on or off.
 * <p>
 * Version 15 accepts the admin's username and password as HTTP Basic Auth on every API call. Version 14 has one
 * password and a session cookie, and other paths; the integration finds out which one it talks to on the first
 * call and remembers it. Private keys, pre-shared keys and the client hook scripts in the answers are never read.
 */
@Service
@RequiredArgsConstructor
public class WgEasyService {
    private static final String SERVICE_NAME = "wg-easy";
    private static final Duration CONNECTED = Duration.ofMinutes(3);
    /** v15 ids are numbers; v14 ids are UUIDs. Nothing else is put into a path. */
    private static final Pattern CLIENT_ID = Pattern.compile("\\d{1,9}|[0-9a-fA-F-]{36}");
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;
    private final SessionCache sessions = new SessionCache();
    /** Integrations known to run wg-easy 14. */
    private final Set<UUID> legacy = ConcurrentHashMap.newKeySet();

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    private boolean isLegacy(Integration integration) {
        return integration.getId() != null && legacy.contains(integration.getId());
    }

    /** wg-easy 14: the password buys a session cookie. */
    private String logIn(Integration integration) {
        Map<String, String> body = Map.of("password", Objects.toString(httpClients.getCredential(integration, "password"), ""));
        ResponseEntity<Void> response = ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).build().post()
                .uri("/api/session").contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toBodilessEntity());
        return Optional.ofNullable(response.getHeaders().get(HttpHeaders.SET_COOKIE)).orElse(List.of()).stream()
                .map(cookie -> cookie.split(";", 2)[0]).filter(cookie -> !cookie.isBlank()).findFirst()
                .orElseThrow(() -> new IntegrationCallException(SERVICE_NAME + " did not start a session.", IntegrationCallException.Reason.AUTH));
    }

    private <T> T legacyCall(Integration integration, Function<String, T> request) {
        return sessions.call(integration, () -> logIn(integration), request);
    }

    private List<Map<String, Object>> rawClients(Integration integration) {
        if (!isLegacy(integration)) {
            try {
                return Objects.requireNonNullElse(ApiResponses.guarded(SERVICE_NAME, () -> client(integration).get().uri("/api/client")
                        .accept(MediaType.APPLICATION_JSON).retrieve().body(LIST)), List.of());
            } catch (HttpClientErrorException.NotFound e) {
                // wg-easy 14 has no /api/client.
                if (integration.getId() != null) legacy.add(integration.getId());
            }
        }
        return Objects.requireNonNullElse(legacyCall(integration, cookie -> ApiResponses.guarded(SERVICE_NAME, () -> client(integration).get()
                .uri("/api/wireguard/client").header(HttpHeaders.COOKIE, cookie).accept(MediaType.APPLICATION_JSON).retrieve().body(LIST))), List.of());
    }

    public void testConnection(Integration integration) {
        rawClients(integration);
    }

    public Overview getOverview(Integration integration) {
        List<Client> clients = getClients(integration);
        String version = null;
        String latest = null;
        boolean update = false;
        if (!isLegacy(integration)) {
            Map<String, Object> information = ApiResponses.getObject(SERVICE_NAME, client(integration), "/api/information");
            version = text(information, "currentRelease");
            latest = text(ApiResponses.child(information, "latestRelease"), "version");
            update = Boolean.TRUE.equals(information.get("updateAvailable"));
        } else {
            Object release = legacyCall(integration, cookie -> client(integration).get().uri("/api/release").header(HttpHeaders.COOKIE, cookie)
                    .retrieve().body(Object.class));
            version = release == null ? null : String.valueOf(release);
        }
        return new Overview(version, latest, update, clients.size(), (int) clients.stream().filter(Client::enabled).count(),
                (int) clients.stream().filter(Client::connected).count(), clients.stream().mapToLong(Client::received).sum(),
                clients.stream().mapToLong(Client::sent).sum());
    }

    public List<Client> getClients(Integration integration) {
        return toClients(rawClients(integration), Instant.now());
    }

    /** Both versions: v15 writes ipv4Address, v14 address; v14 has no expiry. */
    static List<Client> toClients(List<Map<String, Object>> clients, Instant now) {
        return clients.stream().map(client -> {
                    Long handshake = ApiResponses.epochSeconds(text(client, "latestHandshakeAt"));
                    Long expires = ApiResponses.epochSeconds(text(client, "expiresAt"));
                    return new Client(text(client, "id"), text(client, "name"),
                            text(client, "ipv4Address") != null ? text(client, "ipv4Address") : text(client, "address"),
                            !Boolean.FALSE.equals(client.get("enabled")),
                            handshake != null && handshake >= now.minus(CONNECTED).getEpochSecond(), handshake,
                            number(client.get("transferRx")), number(client.get("transferTx")), expires,
                            expires != null && expires <= now.getEpochSecond());
                })
                .sorted(Comparator.comparing(Client::connected).reversed().thenComparing(Client::enabled, Comparator.reverseOrder())
                        .thenComparing(client -> Objects.toString(client.name(), "")))
                .toList();
    }

    /** Turns a client on or off. */
    public void setEnabled(Integration integration, String id, boolean enabled) {
        if (id == null || !CLIENT_ID.matcher(id).matches()) {
            throw new IllegalStateException("Unknown WireGuard client.");
        }
        String verb = enabled ? "enable" : "disable";
        rawClients(integration);
        if (isLegacy(integration)) {
            legacyCall(integration, cookie -> ApiResponses.guarded(SERVICE_NAME, () -> client(integration).post()
                    .uri("/api/wireguard/client/{id}/" + verb, id).header(HttpHeaders.COOKIE, cookie).retrieve().toBodilessEntity()));
        } else {
            ApiResponses.guarded(SERVICE_NAME, () -> client(integration).post().uri("/api/client/{id}/" + verb, id).retrieve().toBodilessEntity());
        }
    }

    private static long number(Object value) {
        return value instanceof Number number ? number.longValue() : 0;
    }
}
