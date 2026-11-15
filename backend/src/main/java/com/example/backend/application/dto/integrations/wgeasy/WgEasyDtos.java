package com.example.backend.application.dto.integrations.wgeasy;

/** Response shapes for the wg-easy (WireGuard) widgets. Keys, pre-shared keys and hook scripts are never included. */
public final class WgEasyDtos {
    private WgEasyDtos() {
    }

    /** {@code latestVersion} and {@code updateAvailable} come from wg-easy's own release check (version 15). */
    public record Overview(String version, String latestVersion, boolean updateAvailable, int clients, int enabled, int connected,
                           long received, long sent) {
    }

    /**
     * {@code connected} means a handshake in the last three minutes, which WireGuard renews every two while traffic
     * flows. {@code expires} is null for clients that never expire (and on wg-easy 14, which has no expiry).
     */
    public record Client(String id, String name, String address, boolean enabled, boolean connected, Long lastHandshake,
                         long received, long sent, Long expires, boolean expired) {
    }
}
