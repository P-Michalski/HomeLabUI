package com.example.backend.application.service.integrations.traefik;

import com.example.backend.application.dto.integrations.traefik.TraefikDtos.EntryPoint;
import com.example.backend.application.dto.integrations.traefik.TraefikDtos.HttpService;
import com.example.backend.application.dto.integrations.traefik.TraefikDtos.Overview;
import com.example.backend.application.dto.integrations.traefik.TraefikDtos.Problem;
import com.example.backend.application.dto.integrations.traefik.TraefikDtos.Router;
import com.example.backend.application.service.integrations.core.ApiResponses;
import com.example.backend.application.service.integrations.core.IntegrationHttpClientFactory;
import com.example.backend.domain.integrations.integration.Integration;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Stream;

import static com.example.backend.application.service.integrations.core.ApiResponses.child;
import static com.example.backend.application.service.integrations.core.ApiResponses.text;
import static com.example.backend.application.service.integrations.core.ApiResponses.whole;

@Service
@RequiredArgsConstructor
public class TraefikService {
    private static final String SERVICE_NAME = "Traefik";
    private static final String INTERNAL_PROVIDER = "internal";
    private static final int PER_PAGE = 200;

    private final IntegrationHttpClientFactory httpClients;

    private Map<String, Object> object(Integration integration, String path) {
        return ApiResponses.getObject(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), "/api" + path);
    }

    private List<Map<String, Object>> list(Integration integration, String path) {
        return ApiResponses.getList(SERVICE_NAME, httpClients.getRestClientBuilder(integration).build(), "/api" + path + "?per_page={perPage}", PER_PAGE);
    }

    public void testConnection(Integration integration) {
        object(integration, "/version");
    }

    public Overview getOverview(Integration integration) {
        return toOverview(object(integration, "/version"), object(integration, "/overview"));
    }

    public List<Router> getHttpRouters(Integration integration) {
        return toRouters("HTTP", list(integration, "/http/routers"));
    }

    public List<Router> getTcpUdpRouters(Integration integration) {
        return Stream.concat(toRouters("TCP", list(integration, "/tcp/routers")).stream(), toRouters("UDP", list(integration, "/udp/routers")).stream()).toList();
    }

    public List<HttpService> getServices(Integration integration) {
        return toServices(list(integration, "/http/services"));
    }

    public List<EntryPoint> getEntryPoints(Integration integration) {
        return list(integration, "/entrypoints").stream()
                .map(entryPoint -> new EntryPoint(text(entryPoint, "name"), text(entryPoint, "address")))
                .sorted(Comparator.comparing(EntryPoint::name))
                .toList();
    }

    public List<Problem> getProblems(Integration integration) {
        return toProblems(getHttpRouters(integration), getTcpUdpRouters(integration), getServices(integration));
    }

    static Overview toOverview(Map<String, Object> version, Map<String, Object> overview) {
        List<Map<String, Object>> sections = Stream.of("http", "tcp", "udp").map(section -> child(overview, section)).toList();
        long routers = sections.stream().mapToLong(section -> whole(child(section, "routers"), "total")).sum();
        long services = sections.stream().mapToLong(section -> whole(child(section, "services"), "total")).sum();
        long middlewares = sections.stream().mapToLong(section -> whole(child(section, "middlewares"), "total")).sum();
        long warnings = sections.stream().mapToLong(TraefikService::warnings).sum();
        long errors = sections.stream().mapToLong(TraefikService::errors).sum();
        List<String> providers = overview.get("providers") instanceof List<?> names ? names.stream().map(String::valueOf).toList() : List.of();
        return new Overview(text(version, "Version"), routers, services, middlewares, warnings, errors, whole(child(overview, "certificates"), "total"), providers);
    }

    private static long warnings(Map<String, Object> section) {
        return Stream.of("routers", "services", "middlewares").mapToLong(part -> whole(child(section, part), "warnings")).sum();
    }

    private static long errors(Map<String, Object> section) {
        return Stream.of("routers", "services", "middlewares").mapToLong(part -> whole(child(section, part), "errors")).sum();
    }

    /** Traefik's own API and dashboard routes are left out, because users did not configure them. */
    static List<Router> toRouters(String protocol, List<Map<String, Object>> routers) {
        return routers.stream()
                .filter(router -> !INTERNAL_PROVIDER.equals(text(router, "provider")))
                .map(router -> new Router(text(router, "name"), protocol, text(router, "rule"), text(router, "service"), text(router, "status"), text(router, "provider"), errorsOf(router)))
                .sorted(Comparator.comparing((Router router) -> "enabled".equals(router.status())).thenComparing(Router::name))
                .toList();
    }

    static List<HttpService> toServices(List<Map<String, Object>> services) {
        return services.stream()
                .filter(service -> !INTERNAL_PROVIDER.equals(text(service, "provider")))
                .map(service -> {
                    Map<String, Object> servers = child(service, "serverStatus");
                    long up = servers.values().stream().filter("UP"::equals).count();
                    return new HttpService(text(service, "name"), text(service, "type"), text(service, "status"), text(service, "provider"), up, servers.size(), errorsOf(service));
                })
                .sorted(Comparator.comparing((HttpService service) -> service.serversUp() == service.serversTotal() && "enabled".equals(service.status()))
                        .thenComparing(HttpService::name))
                .toList();
    }

    static List<Problem> toProblems(List<Router> httpRouters, List<Router> otherRouters, List<HttpService> services) {
        List<Problem> problems = new ArrayList<>();
        Stream.concat(httpRouters.stream(), otherRouters.stream())
                .filter(router -> !router.errors().isEmpty() || !"enabled".equals(router.status()))
                .map(router -> new Problem(router.name(), router.protocol() + " router", router.errors().isEmpty() ? router.status() : String.join("; ", router.errors())))
                .forEach(problems::add);
        services.stream()
                .filter(service -> !service.errors().isEmpty() || !"enabled".equals(service.status()) || service.serversUp() < service.serversTotal())
                .map(service -> new Problem(service.name(), "Service", service.errors().isEmpty()
                        ? (service.serversTotal() - service.serversUp()) + " of " + service.serversTotal() + " servers down"
                        : String.join("; ", service.errors())))
                .forEach(problems::add);
        return problems;
    }

    private static List<String> errorsOf(Map<String, Object> item) {
        return item.get("error") instanceof List<?> errors ? errors.stream().map(String::valueOf).toList() : List.of();
    }
}
