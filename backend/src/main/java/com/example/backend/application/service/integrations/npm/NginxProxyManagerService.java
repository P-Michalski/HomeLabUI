package com.example.backend.application.service.integrations.npm;

import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.AccessList;
import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.AuditEntry;
import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.Certificate;
import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.DeadHost;
import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.Overview;
import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.ProxyHost;
import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.Redirect;
import com.example.backend.application.dto.integrations.npm.NginxProxyManagerDtos.Stream;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class NginxProxyManagerService {
    private static final String SERVICE_NAME = "Nginx Proxy Manager";
    private static final DateTimeFormatter DATE_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final long TOKEN_SAFETY_MARGIN_SECONDS = 60;
    private static final int AUDIT_ENTRIES = 30;
    private static final ParameterizedTypeReference<Map<String, Object>> OBJECT = new ParameterizedTypeReference<>() {
    };
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LIST = new ParameterizedTypeReference<>() {
    };

    private record CachedToken(String token, Instant expires, int configuration) {
    }

    private final IntegrationHttpClientFactory httpClients;
    private final Map<UUID, CachedToken> tokens = new ConcurrentHashMap<>();

    /** Editing an integration must not keep using a token issued for its old address or login. */
    private static int configurationOf(Integration integration) {
        return Objects.hash(integration.getUrl(), integration.getAuthCredentials(), integration.getSettings());
    }

    private String logIn(Integration integration) {
        Map<String, String> login = Map.of(
                "identity", String.valueOf(httpClients.getCredential(integration, "username")),
                "secret", String.valueOf(httpClients.getCredential(integration, "password")));
        Map<String, Object> response;
        try {
            response = httpClients.getRestClientBuilder(integration).build().post().uri("/api/tokens")
                    .contentType(MediaType.APPLICATION_JSON).body(login).retrieve().body(OBJECT);
        } catch (HttpClientErrorException e) {
            throw new IllegalStateException("Nginx Proxy Manager rejected the email or password.");
        }

        if (response == null || response.get("token") == null) {
            throw new IllegalStateException("Nginx Proxy Manager did not return a session.");
        }
        if (integration.getId() != null) {
            tokens.put(integration.getId(), new CachedToken(text(response, "token"), parseExpiry(text(response, "expires")), configurationOf(integration)));
        }
        return text(response, "token");
    }

    private static Instant parseExpiry(String expires) {
        try {
            return Instant.parse(expires);
        } catch (RuntimeException e) {
            return Instant.EPOCH;
        }
    }

    private String token(Integration integration) {
        CachedToken cached = integration.getId() == null ? null : tokens.get(integration.getId());
        boolean usable = cached != null && cached.configuration() == configurationOf(integration)
                && cached.expires().isAfter(Instant.now().plusSeconds(TOKEN_SAFETY_MARGIN_SECONDS));
        return usable ? cached.token() : logIn(integration);
    }

    private <T> T call(Integration integration, Function<RestClient, T> request) {
        return ApiResponses.guarded(SERVICE_NAME, () -> {
            try {
                return request.apply(authorized(integration, token(integration)));
            } catch (HttpClientErrorException.Unauthorized e) {
                // The token may have been revoked, for example when the server restarted with a new secret.
                if (integration.getId() != null) {
                    tokens.remove(integration.getId());
                }
                return request.apply(authorized(integration, logIn(integration)));
            }
        });
    }

    private RestClient authorized(Integration integration, String token) {
        return httpClients.getRestClientBuilder(integration).defaultHeaders(headers -> headers.setBearerAuth(token)).build();
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        List<Map<String, Object>> body = call(integration, client -> client.get().uri("/api" + path).retrieve().body(LIST));
        return body == null ? List.of() : body;
    }

    private Map<String, Object> object(Integration integration, String path) {
        Map<String, Object> body = call(integration, client -> client.get().uri("/api" + path).retrieve().body(OBJECT));
        return body == null ? Map.of() : body;
    }

    public void testConnection(Integration integration) {
        object(integration, "/reports/hosts");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/"), object(integration, "/reports/hosts"), list(integration, "/nginx/certificates").size());
    }

    public List<ProxyHost> getProxyHosts(Integration integration) {
        return toProxyHosts(list(integration, "/nginx/proxy-hosts"));
    }

    public List<Redirect> getRedirects(Integration integration) {
        return list(integration, "/nginx/redirection-hosts").stream()
                .map(host -> new Redirect(domains(host), text(host, "forward_domain_name"), whole(host, "forward_http_code"), flag(host, "enabled"), isOnline(host)))
                .toList();
    }

    public List<Stream> getStreams(Integration integration) {
        return list(integration, "/nginx/streams").stream()
                .map(stream -> new Stream(whole(stream, "incoming_port"), text(stream, "forwarding_host") + ":" + whole(stream, "forwarding_port"),
                        flag(stream, "tcp_forwarding"), flag(stream, "udp_forwarding"), flag(stream, "enabled"), isOnline(stream)))
                .sorted(Comparator.comparingLong(Stream::incomingPort))
                .toList();
    }

    public List<DeadHost> getDeadHosts(Integration integration) {
        return list(integration, "/nginx/dead-hosts").stream()
                .map(host -> new DeadHost(domains(host), hasCertificate(host), flag(host, "enabled"), isOnline(host)))
                .toList();
    }

    public List<Certificate> getCertificates(Integration integration) {
        return toCertificates(list(integration, "/nginx/certificates"));
    }

    public List<AccessList> getAccessLists(Integration integration) {
        return toAccessLists(list(integration, "/nginx/access-lists?expand=items,clients"));
    }

    public List<AuditEntry> getAudit(Integration integration) {
        return toAudit(list(integration, "/audit-log"));
    }

    static Overview toOverview(Map<String, Object> status, Map<String, Object> hosts, int certificates) {
        Map<String, Object> version = child(status, "version");
        return new Overview(
                whole(version, "major") + "." + whole(version, "minor") + "." + whole(version, "revision"),
                whole(hosts, "proxy"),
                whole(hosts, "redirection"),
                whole(hosts, "stream"),
                whole(hosts, "dead"),
                certificates
        );
    }

    /** Hosts with an nginx error come first, because those are the ones not being served. */
    static List<ProxyHost> toProxyHosts(List<Map<String, Object>> hosts) {
        return hosts.stream()
                .map(host -> new ProxyHost(
                        domains(host),
                        text(host, "forward_scheme") + "://" + text(host, "forward_host") + ":" + whole(host, "forward_port"),
                        hasCertificate(host),
                        flag(host, "ssl_forced"),
                        whole(host, "access_list_id") > 0,
                        flag(host, "enabled"),
                        isOnline(host),
                        text(child(host, "meta"), "nginx_err")
                ))
                .sorted(Comparator.comparing(ProxyHost::online).thenComparing(host -> host.domains().isEmpty() ? "" : host.domains().get(0)))
                .toList();
    }

    /** The API also returns the certificate and its private key, which must never leave this class. */
    static List<Certificate> toCertificates(List<Map<String, Object>> certificates) {
        return certificates.stream()
                .map(certificate -> new Certificate(text(certificate, "nice_name"), text(certificate, "provider"), domains(certificate), epochSeconds(text(certificate, "expires_on"))))
                .sorted(Comparator.comparing(Certificate::expires, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    static List<AccessList> toAccessLists(List<Map<String, Object>> lists) {
        return lists.stream()
                .map(list -> new AccessList(text(list, "name"), whole(list, "proxy_host_count"), size(list, "items"), size(list, "clients"), flag(list, "satisfy_any")))
                .sorted(Comparator.comparing(AccessList::name))
                .toList();
    }

    static List<AuditEntry> toAudit(List<Map<String, Object>> entries) {
        return entries.stream()
                .limit(AUDIT_ENTRIES)
                .map(entry -> new AuditEntry(epochSeconds(text(entry, "created_on")), text(entry, "action"), text(entry, "object_type"), subject(child(entry, "meta"))))
                .toList();
    }

    /** Audit entries store a copy of the change, so only the fields that name the object are read. */
    private static String subject(Map<String, Object> meta) {
        if (meta.get("domain_names") instanceof List<?> names && !names.isEmpty()) {
            return String.valueOf(names.get(0));
        }
        for (String key : List.of("nice_name", "name", "incoming_port", "email")) {
            if (meta.get(key) != null) {
                return meta.get(key).toString();
            }
        }
        return null;
    }

    private static List<String> domains(Map<String, Object> host) {
        return host.get("domain_names") instanceof List<?> names ? names.stream().map(String::valueOf).toList() : List.of();
    }

    private static boolean hasCertificate(Map<String, Object> host) {
        Object certificate = host.get("certificate_id");
        return certificate instanceof Number number ? number.longValue() > 0 : certificate != null;
    }

    private static boolean isOnline(Map<String, Object> host) {
        return !Boolean.FALSE.equals(child(host, "meta").get("nginx_online"));
    }

    private static int size(Map<String, Object> map, String key) {
        return map.get(key) instanceof List<?> list ? list.size() : 0;
    }

    private static Long epochSeconds(String date) {
        try {
            return date == null ? null : LocalDateTime.parse(date, DATE_FORMAT).toEpochSecond(ZoneOffset.UTC);
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
