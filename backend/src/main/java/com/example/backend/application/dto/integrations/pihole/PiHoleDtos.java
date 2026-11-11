package com.example.backend.application.dto.integrations.pihole;

/** Response shapes for the PiHole widgets. */
public final class PiHoleDtos {
    private PiHoleDtos() {
    }

    public record Overview(long queries, long blocked, double percentBlocked, long cached, long blocklistDomains, long clients, String blocking) {
    }

    /** Seconds until blocking turns itself back on, when it was turned off for a while. */
    public record Blocking(String state, Long secondsLeft) {
    }

    public record Ranked(String name, long count) {
    }

    public record Upstream(String name, String address, long count, double responseSeconds) {
    }

    public record Component(String name, String installed, String latest, boolean updateAvailable) {
    }

    public record Message(String type, String text, Long time) {
    }
}
