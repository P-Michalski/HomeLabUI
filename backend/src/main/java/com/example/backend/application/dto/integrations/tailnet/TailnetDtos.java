package com.example.backend.application.dto.integrations.tailnet;

import java.util.List;

/**
 * One model for a tailnet, whether its control server is Headscale or Tailscale's own. Fields one of them does not
 * know are null: Headscale does not report client versions or updates. Node and machine keys are never included.
 */
public final class TailnetDtos {
    private TailnetDtos() {
    }

    /** {@code updatesAvailable} is null when the control server does not know client versions (Headscale). */
    public record Overview(String version, int nodes, int online, int users, int expiringSoon, int expired, Integer updatesAvailable) {
    }

    /** {@code expires} is null when the key never expires; {@code authorized} is null when the server has no approval step. */
    public record Node(String name, String hostname, String user, List<String> addresses, boolean online, Long lastSeen, Long expires,
                       String os, String clientVersion, Boolean updateAvailable, List<String> tags, Boolean authorized) {
    }
}
