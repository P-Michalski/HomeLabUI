package com.example.backend.application.service.integrations.authentik;

import com.example.backend.application.dto.integrations.authentik.AuthentikDtos.Application;
import com.example.backend.application.dto.integrations.authentik.AuthentikDtos.Outpost;
import com.example.backend.application.dto.integrations.authentik.AuthentikDtos.Overview;
import com.example.backend.application.dto.integrations.authentik.AuthentikDtos.SignIn;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationCallException;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.time.Clock;
import java.time.Duration;
import java.util.*;
import java.util.stream.Stream;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.children;
import static com.example.backend.application.service.integrations.core.ApiResponses.flag;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

/**
 * authentik, the identity provider in front of the homelab's applications: sign-ins, failed sign-ins, applications
 * and outposts. Reads API v3 with an API token (Bearer) of a user that may read users, events and applications.
 * Event contexts are not passed on; only the user, action, address and place of a sign-in are.
 */
@Service
public class AuthentikService {
    private static final String SERVICE_NAME = "authentik";
    private static final int SIGN_INS = 30;
    /** An outpost instance checks in every few seconds; one silent for this long is down. */
    static final Duration OUTPOST_SILENCE = Duration.ofMinutes(10);

    private final IntegrationHttpClientFactory httpClients;
    private final Clock clock;

    @Autowired
    public AuthentikService(IntegrationHttpClientFactory httpClients) {
        this(httpClients, Clock.systemUTC());
    }

    AuthentikService(IntegrationHttpClientFactory httpClients, Clock clock) {
        this.httpClients = httpClients;
        this.clock = clock;
    }

    private RestClient client(Integration integration) {
        return httpClients.getRestClientBuilder(integration).build();
    }

    private Map<String, Object> get(Integration integration, String path, Object... variables) {
        return ApiResponses.guarded(SERVICE_NAME, () -> {
            try {
                Map<String, Object> body = client(integration).get().uri(path, variables).retrieve()
                        .body(new org.springframework.core.ParameterizedTypeReference<Map<String, Object>>() {
                        });
                return body == null ? Map.<String, Object>of() : body;
            } catch (org.springframework.web.client.HttpClientErrorException.Forbidden e) {
                // authentik answers 403 both for a wrong token and for a token without the permission; the body tells them apart.
                if (e.getResponseBodyAsString().contains("Token invalid")) {
                    throw new IntegrationCallException(SERVICE_NAME + " rejected the API token (invalid or expired).", IntegrationCallException.Reason.AUTH);
                }
                throw new IntegrationCallException(SERVICE_NAME + " does not allow this token's user to read that data.", IntegrationCallException.Reason.FORBIDDEN);
            }
        });
    }

    private long count(Integration integration, String path) {
        return whole(child(get(integration, path), "pagination"), "count");
    }

    public void testConnection(Integration integration) {
        // Reading users needs a token, and the right to view them, which the widgets need too.
        get(integration, "/api/v3/core/users/?page_size=1");
    }

    public Overview getOverview(Integration integration) {
        Map<String, Object> version = get(integration, "/api/v3/admin/version/");
        long users = count(integration, "/api/v3/core/users/?page_size=1&type=internal") + count(integration, "/api/v3/core/users/?page_size=1&type=external");
        List<Outpost> outposts = getOutposts(integration);
        long now = clock.instant().getEpochSecond();
        long failed = failedSignIns(integration).stream().filter(signIn -> signIn.time() != null && now - signIn.time() < 86_400).count();
        Long failedTasks;
        try {
            failedTasks = count(integration, "/api/v3/tasks/tasks/?page_size=1&aggregated_status=error");
        } catch (IntegrationCallException e) {
            failedTasks = null;
        } catch (org.springframework.web.client.HttpClientErrorException.NotFound e) {
            // Before 2025.8 there is no task API.
            failedTasks = null;
        }
        return new Overview(text(version, "version_current"), text(version, "version_latest"), flag(version, "outdated"), users,
                count(integration, "/api/v3/core/applications/?page_size=1&superuser_full_list=true"),
                count(integration, "/api/v3/core/authenticated_sessions/?page_size=1"), failed, outposts.size(),
                outposts.stream().filter(outpost -> !outpost.connected()).count(), failedTasks);
    }

    /** Sign-ins and failed sign-ins, newest first. */
    public List<SignIn> getSignIns(Integration integration) {
        return Stream.concat(events(integration, "login").stream(), failedSignIns(integration).stream())
                .sorted(Comparator.comparing(SignIn::time, Comparator.nullsLast(Comparator.reverseOrder())))
                .limit(SIGN_INS)
                .toList();
    }

    private List<SignIn> failedSignIns(Integration integration) {
        return events(integration, "login_failed");
    }

    /** authentik's action filter matches parts of names ("login" also finds "login_failed"), so the action is checked again. */
    private List<SignIn> events(Integration integration, String action) {
        return toSignIns(children(get(integration, "/api/v3/events/events/?action={action}&ordering=-created&page_size={size}", action, SIGN_INS), "results"))
                .stream().filter(signIn -> action.equals(signIn.action())).toList();
    }

    public List<Application> getApplications(Integration integration) {
        return toApplications(children(get(integration, "/api/v3/core/applications/?superuser_full_list=true&page_size=100&ordering=name"), "results"));
    }

    public List<Outpost> getOutposts(Integration integration) {
        List<Map<String, Object>> outposts = children(get(integration, "/api/v3/outposts/instances/?page_size=100"), "results");
        List<Outpost> result = new ArrayList<>();
        for (Map<String, Object> outpost : outposts) {
            List<Map<String, Object>> health = ApiResponses.getList(SERVICE_NAME, client(integration), "/api/v3/outposts/instances/{id}/health/",
                    text(outpost, "pk"));
            result.add(toOutpost(outpost, health, clock.instant().getEpochSecond()));
        }
        result.sort(Comparator.comparing(Outpost::connected).thenComparing(Outpost::name));
        return result;
    }

    static List<SignIn> toSignIns(List<Map<String, Object>> events) {
        return events.stream().map(event -> {
            Map<String, Object> context = child(event, "context");
            Map<String, Object> geo = child(context, "geo");
            String user = Objects.requireNonNullElse(text(child(event, "user"), "username"), Objects.toString(text(context, "username"), "?"));
            String ip = text(event, "client_ip");
            if (ip != null && ip.startsWith("::ffff:")) ip = ip.substring(7);
            String place = String.join(", ", Stream.of(text(geo, "city"), text(geo, "country")).filter(Objects::nonNull).toList());
            return new SignIn(user, text(event, "action"), ip, ApiResponses.epochSeconds(text(event, "created")), place.isEmpty() ? null : place);
        }).toList();
    }

    static List<Application> toApplications(List<Map<String, Object>> applications) {
        return applications.stream().map(app -> {
            Map<String, Object> provider = child(app, "provider_obj");
            String launch = Objects.requireNonNullElse(text(app, "launch_url"), Objects.toString(text(app, "meta_launch_url"), ""));
            return new Application(text(app, "name"), text(app, "slug"), blankToNull(text(app, "group")), text(provider, "name"),
                    text(provider, "verbose_name"), blankToNull(launch));
        }).toList();
    }

    static Outpost toOutpost(Map<String, Object> outpost, List<Map<String, Object>> health, long now) {
        Long lastSeen = health.stream().map(instance -> ApiResponses.epochSeconds(text(instance, "last_seen"))).filter(Objects::nonNull)
                .max(Long::compare).orElse(null);
        Map<String, Object> newest = health.stream().max(Comparator.comparing(instance -> Objects.toString(text(instance, "last_seen"), ""))).orElse(Map.of());
        return new Outpost(text(outpost, "name"), text(outpost, "type"),
                outpost.get("providers") instanceof List<?> providers ? providers.size() : 0, lastSeen, text(newest, "version"),
                flag(newest, "version_outdated"), lastSeen != null && now - lastSeen < OUTPOST_SILENCE.toSeconds());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
