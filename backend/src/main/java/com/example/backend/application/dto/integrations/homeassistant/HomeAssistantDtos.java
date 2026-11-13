package com.example.backend.application.dto.integrations.homeassistant;

/** Response shapes for the HomeAssistant widgets. */
public final class HomeAssistantDtos {
    private HomeAssistantDtos() {
    }

    public record Overview(String version, String locationName, String state, long entities, long automations, long automationsOn,
                           long unavailable, long updates) {
    }

    public record Unavailable(String entityId, String name, String domain, Long since) {
    }

    public record Update(String entityId, String name, String installed, String latest, boolean installing) {
    }

    public record Automation(String entityId, String name, boolean enabled, Long lastTriggered) {
    }

    public record Activity(String name, String message, String entityId, Long when) {
    }
}
