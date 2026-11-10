package com.example.backend.application.dto.integrations.npm;

import java.util.List;

/** Response shapes for the Nginx Proxy Manager widgets. Certificates never carry their key material. */
public final class NginxProxyManagerDtos {
    private NginxProxyManagerDtos() {
    }

    public record Overview(String version, long proxyHosts, long redirects, long streams, long deadHosts, int certificates) {
    }

    public record ProxyHost(List<String> domains, String target, boolean ssl, boolean forceSsl, boolean accessRestricted, boolean enabled, boolean online, String error) {
    }

    public record Redirect(List<String> domains, String target, long statusCode, boolean enabled, boolean online) {
    }

    public record Stream(long incomingPort, String target, boolean tcp, boolean udp, boolean enabled, boolean online) {
    }

    public record DeadHost(List<String> domains, boolean ssl, boolean enabled, boolean online) {
    }

    public record Certificate(String name, String provider, List<String> domains, Long expires) {
    }

    public record AccessList(String name, long proxyHosts, int users, int rules, boolean satisfyAny) {
    }

    public record AuditEntry(Long time, String action, String objectType, String subject) {
    }
}
