package com.example.backend.application.service.integrations.pihole;

import com.example.backend.application.dto.integrations.pihole.PiHoleDtos.Blocking;
import com.example.backend.application.dto.integrations.pihole.PiHoleDtos.Component;
import com.example.backend.application.dto.integrations.pihole.PiHoleDtos.Message;
import com.example.backend.application.dto.integrations.pihole.PiHoleDtos.Overview;
import com.example.backend.application.dto.integrations.pihole.PiHoleDtos.Ranked;
import com.example.backend.application.dto.integrations.pihole.PiHoleDtos.Upstream;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.application.service.integrations.core.SessionCache;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;

import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.decimal;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class PiHoleService {
    private static final String SERVICE_NAME = "Pi-hole";
    private static final String API = "/api";
    private static final String SESSION_HEADER = "X-FTL-SID";
    private static final int TOP_ENTRIES = 15;
    /** Pi-hole lists answers from its blocklist and cache as if they came from upstream servers. */
    private static final Set<String> PSEUDO_UPSTREAMS = Set.of("blocklist", "cache");
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };

    private final IntegrationHttpClientFactory httpClients;
    private final SessionCache sessions = new SessionCache();

    private String logIn(Integration integration) {
        Map<String, Object> response;
        try {
            response = httpClients.getRestClientBuilder(integration).build().post().uri(API + "/auth")
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("password", String.valueOf(httpClients.getCredential(integration, "password"))))
                    .retrieve().body(OBJECT);
        } catch (HttpClientErrorException e) {
            throw new IllegalStateException("Pi-hole rejected the password.");
        } catch (ResourceAccessException e) {
            throw new IllegalStateException("Cannot reach Pi-hole.");
        }
        Map<String, Object> session = child(response == null ? Map.of() : response, "session");
        if (!flag(session, "valid")) {
            throw new IllegalStateException("Pi-hole rejected the password.");
        }
        // Pi-hole without a password reports a valid session that has no id.
        return session.get("sid") == null ? "" : text(session, "sid");
    }

    private RestClient client(Integration integration, String sid) {
        RestClient.Builder builder = httpClients.getRestClientBuilder(integration);
        return (sid.isEmpty() ? builder : builder.defaultHeader(SESSION_HEADER, sid)).build();
    }

    private Map<String, Object> object(Integration integration, String path, Object... variables) {
        return sessions.call(integration, () -> logIn(integration), sid -> {
            try {
                return ApiResponses.getObjectUnguarded(client(integration, sid), API + path, variables);
            } catch (ResourceAccessException e) {
                throw new IllegalStateException("Cannot reach Pi-hole.");
            }
        });
    }

    /** Opens a session and closes it again, because Pi-hole only allows a limited number of them. */
    public void testConnection(Integration integration) {
        String sid = logIn(integration);
        if (!sid.isEmpty()) {
            ApiResponses.guarded(SERVICE_NAME, () -> client(integration, sid).delete().uri(API + "/auth").retrieve().toBodilessEntity());
        }
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/stats/summary"), object(integration, "/dns/blocking"));
    }

    public Blocking getBlocking(Integration integration) {
        Map<String, Object> blocking = object(integration, "/dns/blocking");
        return new Blocking(text(blocking, "blocking"), blocking.get("timer") instanceof Number timer ? Math.round(timer.doubleValue()) : null);
    }

    /** Turns ad blocking on or off. Pi-hole turns it back on by itself after the given number of seconds, if any. */
    public void setBlocking(Integration integration, boolean enabled, Long seconds) {
        Map<String, Object> body = new HashMap<>();
        body.put("blocking", enabled);
        body.put("timer", enabled ? null : seconds);
        sessions.call(integration, () -> logIn(integration), sid -> {
            try {
                return client(integration, sid).post().uri(API + "/dns/blocking").contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toBodilessEntity();
            } catch (ResourceAccessException e) {
                throw new IllegalStateException("Cannot reach Pi-hole.");
            }
        });
    }

    public List<Ranked> getTopDomains(Integration integration) {
        return toRanked(children(object(integration, "/stats/top_domains?count={count}", TOP_ENTRIES), "domains"), "domain");
    }

    public List<Ranked> getTopBlocked(Integration integration) {
        return toRanked(children(object(integration, "/stats/top_domains?blocked=true&count={count}", TOP_ENTRIES), "domains"), "domain");
    }

    public List<Ranked> getTopClients(Integration integration) {
        return children(object(integration, "/stats/top_clients?count={count}", TOP_ENTRIES), "clients").stream()
                .map(client -> new Ranked(text(client, "name") == null || text(client, "name").isEmpty() ? text(client, "ip") : text(client, "name"), whole(client, "count")))
                .toList();
    }

    public List<Upstream> getUpstreams(Integration integration) {
        return toUpstreams(children(object(integration, "/stats/upstreams"), "upstreams"));
    }

    public List<Component> getUpdates(Integration integration) {
        return toComponents(child(object(integration, "/info/version"), "version"));
    }

    public List<Message> getMessages(Integration integration) {
        return children(object(integration, "/info/messages"), "messages").stream()
                .map(message -> new Message(text(message, "type"), text(message, "plain"), whole(message, "timestamp")))
                .toList();
    }

    static Overview toOverview(Map<String, Object> summary, Map<String, Object> blocking) {
        Map<String, Object> queries = child(summary, "queries");
        return new Overview(
                whole(queries, "total"),
                whole(queries, "blocked"),
                decimal(queries, "percent_blocked"),
                whole(queries, "cached"),
                whole(child(summary, "gravity"), "domains_being_blocked"),
                whole(child(summary, "clients"), "active"),
                text(blocking, "blocking")
        );
    }

    static List<Ranked> toRanked(List<Map<String, Object>> entries, String nameField) {
        return entries.stream().map(entry -> new Ranked(text(entry, nameField), whole(entry, "count"))).toList();
    }

    /** Only real DNS servers are shown, the busiest first. */
    static List<Upstream> toUpstreams(List<Map<String, Object>> upstreams) {
        return upstreams.stream()
                .filter(upstream -> !PSEUDO_UPSTREAMS.contains(String.valueOf(text(upstream, "ip"))))
                .map(upstream -> {
                    String name = text(upstream, "name");
                    return new Upstream(name == null || name.isEmpty() ? text(upstream, "ip") : name, text(upstream, "ip"), whole(upstream, "count"), decimal(child(upstream, "statistics"), "response"));
                })
                .sorted(Comparator.comparingLong(Upstream::count).reversed())
                .toList();
    }

    static List<Component> toComponents(Map<String, Object> versions) {
        return List.of(component("Core", child(versions, "core")), component("Web interface", child(versions, "web")), component("FTL", child(versions, "ftl")));
    }

    private static Component component(String name, Map<String, Object> version) {
        String installed = text(child(version, "local"), "version");
        String latest = text(child(version, "remote"), "version");
        return new Component(name, installed, latest, latest != null && !Objects.equals(installed, latest));
    }
}
