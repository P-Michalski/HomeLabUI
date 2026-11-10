package com.example.backend.application.service.integrations.gotify;

import com.example.backend.application.dto.integrations.gotify.GotifyDtos.Application;
import com.example.backend.application.dto.integrations.gotify.GotifyDtos.Message;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class GotifyServiceTest {

    @Test
    void applicationsCountTheirMessagesAndRecentOnesComeFirst() {
        List<Application> applications = GotifyService.toApplications(
                List.of(Map.of("id", 1, "name", "old", "lastUsed", "2026-01-01T00:00:00Z"), Map.of("id", 2, "name", "new", "lastUsed", "2026-02-01T00:00:00.123456789Z")),
                List.of(Map.of("appid", 2), Map.of("appid", 2), Map.of("appid", 1)));

        assertEquals("new", applications.get(0).name());
        assertEquals(2, applications.get(0).messages());
    }

    @Test
    void messagesNameTheirApplication() {
        List<Message> messages = GotifyService.toMessages(
                List.of(Map.of("appid", 1, "title", "Done", "message", "ok", "priority", 8), Map.of("appid", 9, "message", "orphan")),
                List.of(Map.of("id", 1, "name", "Backups")));

        assertEquals("Backups", messages.get(0).application());
        assertEquals(8, messages.get(0).priority());
        assertNull(messages.get(1).application());
    }
}
