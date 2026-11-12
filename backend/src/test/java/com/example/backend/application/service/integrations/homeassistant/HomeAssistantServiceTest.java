package com.example.backend.application.service.integrations.homeassistant;

import com.example.backend.application.dto.integrations.homeassistant.HomeAssistantDtos.Activity;
import com.example.backend.application.dto.integrations.homeassistant.HomeAssistantDtos.Automation;
import com.example.backend.application.dto.integrations.homeassistant.HomeAssistantDtos.Overview;
import com.example.backend.application.dto.integrations.homeassistant.HomeAssistantDtos.Unavailable;
import com.example.backend.application.dto.integrations.homeassistant.HomeAssistantDtos.Update;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class HomeAssistantServiceTest {
    private static Map<String, Object> state(String id, String value, Map<String, Object> attributes) {
        return Map.of("entity_id", id, "state", value, "attributes", attributes, "last_changed", "2026-11-11T10:00:00.123456+00:00");
    }

    private static final List<Map<String, Object>> STATES = List.of(
            state("automation.lights", "on", Map.of("friendly_name", "Lights", "last_triggered", "2026-11-11T09:00:00+00:00")),
            state("automation.away", "off", Map.of("friendly_name", "Away mode")),
            state("sensor.door", "unavailable", Map.of("friendly_name", "Door")),
            state("button.restart", "unknown", Map.of()),
            state("update.core", "on", Map.of("title", "Home Assistant Core", "installed_version", "2026.10.1", "latest_version", "2026.11.0")),
            state("update.os", "off", Map.of("title", "Home Assistant Operating System")));

    @Test
    void overviewCountsEntitiesAutomationsProblemsAndUpdates() {
        Overview overview = HomeAssistantService.toOverview(Map.of("version", "2026.11.0", "location_name", "Home", "state", "RUNNING"), STATES);

        assertEquals(6, overview.entities());
        assertEquals(2, overview.automations());
        assertEquals(1, overview.automationsOn());
        assertEquals(1, overview.unavailable());
        assertEquals(1, overview.updates());
    }

    @Test
    void onlyUnavailableEntitiesAreProblems() {
        List<Unavailable> unavailable = HomeAssistantService.toUnavailable(STATES);

        assertEquals(1, unavailable.size());
        assertEquals("Door", unavailable.get(0).name());
        assertEquals("sensor", unavailable.get(0).domain());
        assertEquals(1794391200L, unavailable.get(0).since());
    }

    @Test
    void onlyUpdateEntitiesThatAreOnAreListed() {
        List<Update> updates = HomeAssistantService.toUpdates(STATES);

        assertEquals(1, updates.size());
        assertEquals("Home Assistant Core", updates.get(0).name());
        assertEquals("2026.11.0", updates.get(0).latest());
        assertFalse(updates.get(0).installing());
    }

    @Test
    void automationsAreSortedByNameAndKeepTheirState() {
        List<Automation> automations = HomeAssistantService.toAutomations(STATES);

        assertEquals("Away mode", automations.get(0).name());
        assertFalse(automations.get(0).enabled());
        assertNull(automations.get(0).lastTriggered());
        assertTrue(automations.get(1).enabled());
    }

    @Test
    void activityIsNewestFirstAndDescribesStateChanges() {
        List<Activity> activity = HomeAssistantService.toActivity(List.of(
                Map.of("name", "Sun", "state", "below_horizon", "entity_id", "sun.sun", "when", "2026-11-11T08:00:00+00:00"),
                Map.of("name", "Lights", "message", "triggered by time", "entity_id", "automation.lights", "when", "2026-11-11T09:00:00+00:00"),
                Map.of("name", "Broken", "message", "no time")));

        assertEquals(2, activity.size());
        assertEquals("Lights", activity.get(0).name());
        assertEquals("changed to below_horizon", activity.get(1).message());
    }

    @Test
    void entityDomainIsThePartBeforeTheDot() {
        assertEquals("automation", HomeAssistantService.domain("automation.lights"));
        assertEquals("", HomeAssistantService.domain("nodot"));
    }

    @Test
    void servicesAreOnlyCalledForAutomations() {
        HomeAssistantService service = new HomeAssistantService(null);

        assertThrows(IllegalStateException.class, () -> service.callAutomationService(null, "turn_on", "light.kitchen"));
        assertThrows(IllegalStateException.class, () -> service.callAutomationService(null, "turn_on", "automation.x/../../config"));
        assertThrows(IllegalStateException.class, () -> service.callAutomationService(null, "turn_on", null));
    }
}
