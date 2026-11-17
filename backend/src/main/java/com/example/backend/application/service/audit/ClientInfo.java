package com.example.backend.application.service.audit;

/** Where a request came from: the client's address (behind trusted proxies, the forwarded one) and its browser. */
public record ClientInfo(String ipAddress, String userAgent) {
    public static final ClientInfo NONE = new ClientInfo(null, null);
}
