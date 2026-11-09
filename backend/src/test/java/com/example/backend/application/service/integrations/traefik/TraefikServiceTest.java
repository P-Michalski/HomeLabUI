package com.example.backend.application.service.integrations.traefik;

import com.example.backend.application.dto.integrations.traefik.TraefikDtos.Overview;
import com.example.backend.application.dto.integrations.traefik.TraefikDtos.Problem;
import com.example.backend.application.dto.integrations.traefik.TraefikDtos.Router;
import com.example.backend.application.dto.integrations.traefik.TraefikDtos.HttpService;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

class TraefikServiceTest {

    @Test
    void overviewAddsUpEveryProtocol() {
        Overview overview = TraefikService.toOverview(Map.of("Version", "3.7"), Map.of(
                "http", Map.of("routers", Map.of("total", 4, "errors", 1), "services", Map.of("total", 3, "warnings", 2)),
                "tcp", Map.of("routers", Map.of("total", 1)),
                "providers", List.of("File")));

        assertEquals(5, overview.routers());
        assertEquals(1, overview.errors());
        assertEquals(2, overview.warnings());
        assertEquals(List.of("File"), overview.providers());
    }

    @Test
    void internalRoutersAreHiddenAndBrokenOnesComeFirst() {
        List<Router> routers = TraefikService.toRouters("HTTP", List.of(
                Map.of("name", "api@internal", "provider", "internal", "status", "enabled"),
                Map.of("name", "a@file", "provider", "file", "status", "enabled"),
                Map.of("name", "z@file", "provider", "file", "status", "disabled", "error", List.of("no service"))));

        assertEquals(List.of("z@file", "a@file"), routers.stream().map(Router::name).toList());
        assertEquals(List.of("no service"), routers.get(0).errors());
    }

    @Test
    void servicesCountServersThatAreUp() {
        HttpService service = TraefikService.toServices(List.of(Map.of("name", "app@file", "provider", "file", "status", "enabled",
                "serverStatus", Map.of("http://a", "UP", "http://b", "DOWN")))).get(0);

        assertEquals(1, service.serversUp());
        assertEquals(2, service.serversTotal());
    }

    @Test
    void problemsListBrokenRoutersAndPartlyDownServices() {
        List<Problem> problems = TraefikService.toProblems(
                List.of(new Router("broken", "HTTP", "", "x", "disabled", "file", List.of("no service")),
                        new Router("fine", "HTTP", "", "x", "enabled", "file", List.of())),
                List.of(),
                List.of(new HttpService("app", "loadbalancer", "enabled", "file", 1, 2, List.of())));

        assertEquals(List.of("no service", "1 of 2 servers down"), problems.stream().map(Problem::detail).toList());
    }
}
