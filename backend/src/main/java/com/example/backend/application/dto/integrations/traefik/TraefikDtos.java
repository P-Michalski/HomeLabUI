package com.example.backend.application.dto.integrations.traefik;

import java.util.List;

/** Response shapes for the Traefik widgets. */
public final class TraefikDtos {
    private TraefikDtos() {
    }

    public record Overview(String version, long routers, long services, long middlewares, long warnings, long errors, long certificates, List<String> providers) {
    }

    public record Router(String name, String protocol, String rule, String service, String status, String provider, List<String> errors) {
    }

    public record HttpService(String name, String type, String status, String provider, long serversUp, long serversTotal, List<String> errors) {
    }

    public record EntryPoint(String name, String address) {
    }

    public record Problem(String name, String kind, String detail) {
    }
}
