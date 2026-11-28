package com.example.backend.application.service.integrations.dockge;

import com.example.backend.application.dto.integrations.dockge.DockgeDtos.Overview;
import com.example.backend.application.dto.integrations.dockge.DockgeDtos.Stack;
import org.junit.jupiter.api.Test;

import java.util.Arrays;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class DockgeServiceTest {
    private static final Map<String, Object> STACK_LIST = Map.of("ok", true, "stackList", Map.of(
            "whoami", Map.of("name", "whoami", "status", 3, "isManagedByDockge", true, "tags", List.of()),
            "demo-redis", Map.of("name", "demo-redis", "status", 4, "isManagedByDockge", true, "tags", List.of("cache")),
            "stack", Map.of("name", "stack", "status", 3, "isManagedByDockge", false),
            "draft", Map.of("name", "draft", "status", 1, "isManagedByDockge", true)));

    @Test
    void listsStoppedStacksFirstThenByName() {
        List<Stack> stacks = DockgeService.toStacks(STACK_LIST);

        assertEquals(List.of("demo-redis", "draft", "stack", "whoami"), stacks.stream().map(Stack::name).toList());
        assertEquals("STOPPED", stacks.get(0).status());
        assertEquals(List.of("cache"), stacks.get(0).tags());
        assertEquals("CREATED", stacks.get(1).status());
        assertFalse(stacks.get(2).managed());
    }

    @Test
    void countsStacksAndSeesANewerVersion() {
        Overview overview = DockgeService.toOverview(DockgeService.toStacks(STACK_LIST),
                Map.of("version", "1.5.0", "latestVersion", "1.5.1"));

        assertEquals(4, overview.stacks());
        assertEquals(2, overview.running());
        assertEquals(1, overview.stopped());
        assertEquals(1, overview.notManaged());
        assertTrue(overview.updateAvailable());
        assertFalse(DockgeService.toOverview(List.of(), Map.of("version", "1.5.0", "latestVersion", "1.5.0")).updateAvailable());
    }

    @Test
    void readsAnUnknownStatusCodeAsUnknown() {
        assertEquals("UNKNOWN", DockgeService.status(9));
        assertEquals("UNKNOWN", DockgeService.status(null));
    }

    @Test
    void buildsTheSocketAddressFromTheServiceAddress() {
        assertEquals("ws://192.168.1.123:5001/socket.io/?EIO=4&transport=websocket",
                DockgeService.socketUri("http://192.168.1.123:5001/").toString());
        assertEquals("wss://dockge.lan/socket.io/?EIO=4&transport=websocket", DockgeService.socketUri("https://dockge.lan").toString());
    }

    @Test
    void readsAnAnswerAsOkOnlyWhenDockgeSaysSo() {
        assertTrue(DockgeConnection.ok(List.of(Map.of("ok", true))));
        assertFalse(DockgeConnection.ok(List.of(Map.of("ok", false, "msg", "Incorrect username or password."))));
        assertFalse(DockgeConnection.ok(List.of()));
        assertFalse(DockgeConnection.ok(Arrays.asList((Object) null)));
    }
}
