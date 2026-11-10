package com.example.backend.application.dto.integrations.miniflux;

/** Response shapes for the Miniflux widgets. */
public final class MinifluxDtos {
    private MinifluxDtos() {
    }

    public record Overview(String version, long unread, long feeds, long categories, long failing) {
    }

    public record Feed(String title, String category, long unread, boolean disabled, long errors, String error, Long checked) {
    }

    public record Category(String title, long feeds, long unread) {
    }

    public record Entry(String title, String feed, Long published) {
    }
}
