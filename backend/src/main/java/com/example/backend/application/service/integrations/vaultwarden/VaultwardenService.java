package com.example.backend.application.service.integrations.vaultwarden;

import com.example.backend.application.dto.integrations.vaultwarden.VaultwardenDtos.Overview;
import com.example.backend.application.dto.integrations.vaultwarden.VaultwardenDtos.User;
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
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.util.*;

import static com.example.backend.application.service.integrations.core.ApiResponses.text;

/**
 * Vaultwarden (the Bitwarden-compatible password manager): its users, whether they use two-step login, and its
 * version. Reads the admin panel's JSON with the admin token, as the panel does: one sign-in gives a session cookie
 * that lasts 20 minutes, and is kept, because the panel allows only a few sign-ins every five minutes.
 * <p>
 * The admin API returns users' encrypted vault keys too. Only the fields of {@link User} are ever read from it, and
 * the diagnostics endpoint (which shows the whole configuration, secrets included) is never called.
 */
@Service
@RequiredArgsConstructor
public class VaultwardenService {
    private static final String SERVICE_NAME = "Vaultwarden";
    private static final String COOKIE = "VW_ADMIN";
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;
    private final SessionCache sessions = new SessionCache();

    private String logIn(Integration integration) {
        MultiValueMap<String, String> form = new LinkedMultiValueMap<>();
        form.add("token", Objects.toString(httpClients.getCredential(integration, "password"), ""));
        ResponseEntity<Void> response;
        try {
            response = ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).build().post().uri("/admin")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(form).retrieve().toBodilessEntity());
        } catch (HttpClientErrorException.TooManyRequests e) {
            throw new IntegrationCallException(SERVICE_NAME + " allows only a few admin sign-ins every few minutes. Try again later.",
                    IntegrationCallException.Reason.FORBIDDEN);
        }
        return Optional.ofNullable(response.getHeaders().get(HttpHeaders.SET_COOKIE)).orElse(List.of()).stream()
                .map(cookie -> cookie.split(";", 2)[0]).filter(cookie -> cookie.startsWith(COOKIE + "=")).findFirst()
                .orElseThrow(() -> new IntegrationCallException(SERVICE_NAME + " did not accept the admin token, or the admin panel is disabled "
                        + "(no ADMIN_TOKEN set).", IntegrationCallException.Reason.AUTH));
    }

    private List<Map<String, Object>> rawUsers(Integration integration) {
        return sessions.call(integration, () -> logIn(integration), cookie -> {
            List<Map<String, Object>> users = ApiResponses.guarded(SERVICE_NAME, () -> httpClients.getRestClientBuilder(integration).build().get()
                    .uri("/admin/users").header(HttpHeaders.COOKIE, cookie).accept(MediaType.APPLICATION_JSON).retrieve().body(LIST));
            return users == null ? List.of() : users;
        });
    }

    public void testConnection(Integration integration) {
        rawUsers(integration);
    }

    public Overview getOverview(Integration integration) {
        List<User> users = getUsers(integration);
        String version = null;
        try {
            Object answer = httpClients.getRestClientBuilder(integration).build().get().uri("/api/version").retrieve().body(Object.class);
            version = answer == null ? null : String.valueOf(answer);
        } catch (RuntimeException e) {
            // Older versions have no version endpoint; the rest still works.
        }
        Set<String> organizations = new HashSet<>();
        rawUsers(integration).forEach(user -> {
            if (user.get("organizations") instanceof List<?> list) {
                list.stream().filter(Map.class::isInstance).forEach(org -> organizations.add(String.valueOf(((Map<?, ?>) org).get("id"))));
            }
        });
        return new Overview(version, users.size(), count(users, "ACTIVE"), count(users, "INVITED"), count(users, "DISABLED"),
                users.stream().filter(User::twoStep).count(), organizations.size());
    }

    private static long count(List<User> users, String status) {
        return users.stream().filter(user -> status.equals(user.status())).count();
    }

    public List<User> getUsers(Integration integration) {
        return toUsers(rawUsers(integration));
    }

    /** Vaultwarden's own statuses: 0 enabled, 1 invited, 2 disabled. Only the fields of User are read. */
    static List<User> toUsers(List<Map<String, Object>> users) {
        return users.stream().map(user -> {
                    int status = user.get("_status") instanceof Number number ? number.intValue() : 0;
                    boolean enabled = !Boolean.FALSE.equals(user.get("userEnabled"));
                    String state = !enabled || status == 2 ? "DISABLED" : status == 1 ? "INVITED" : "ACTIVE";
                    return new User(text(user, "name"), text(user, "email"), state, Boolean.TRUE.equals(user.get("twoFactorEnabled")),
                            time(text(user, "lastActive")), time(text(user, "creationDate")),
                            user.get("organizations") instanceof List<?> list ? list.size() : 0);
                })
                .sorted(Comparator.comparing(User::status).thenComparing(user -> Objects.toString(user.email(), "")))
                .toList();
    }

    /** Vaultwarden writes "2026-11-15 13:33:08 +00:00" in some fields and ISO dates in others. */
    private static Long time(String value) {
        if (value == null || value.isBlank()) return null;
        Long iso = ApiResponses.epochSeconds(value);
        if (iso != null) return iso;
        return ApiResponses.epochSeconds(value.replaceFirst("^(\\S+) (\\S+) ([+-]\\d\\d:\\d\\d)$", "$1T$2$3"));
    }
}
