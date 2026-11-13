package com.example.backend.application.service.integrations.upsnap;

import com.example.backend.application.dto.integrations.upsnap.UpSnapDtos.Device;
import com.example.backend.application.dto.integrations.upsnap.UpSnapDtos.Overview;
import org.junit.jupiter.api.Test;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UpSnapServiceTest {
    private static Map<String, Object> device(String id, String name, String status, String shutdownCommand) {
        Map<String, Object> record = new HashMap<>();
        record.put("id", id);
        record.put("name", name);
        record.put("ip", "192.168.1.50");
        record.put("mac", "aa:bb:cc:dd:ee:ff");
        record.put("status", status);
        record.put("shutdown_cmd", shutdownCommand);
        record.put("password", "wol-secret");
        record.put("sol_enabled", false);
        record.put("link", "");
        return record;
    }

    @Test
    void devicesAreSortedByNameAndCarryTheirPortsAndGroups() {
        Map<String, Object> pc = device("pc0000000000001", "gaming PC", "offline", "");
        pc.put("expand", Map.of(
                "ports", List.of(Map.of("name", "SSH", "number", 22, "status", true), Map.of("name", "RDP", "number", 3389, "status", false)),
                "groups", List.of(Map.of("name", "Office"))));
        pc.put("link", "https://pc.lan");
        Map<String, Object> nas = device("nas000000000001", "NAS", "online", "ssh root@nas poweroff");
        nas.put("sol_enabled", true);

        List<Device> devices = UpSnapService.toDevices(List.of(nas, pc));

        assertEquals("gaming PC", devices.get(0).name());
        assertEquals(List.of("Office"), devices.get(0).groups());
        assertEquals(22, devices.get(0).ports().get(0).number());
        assertTrue(devices.get(0).ports().get(0).open());
        assertFalse(devices.get(0).canShutdown());
        assertEquals("https://pc.lan", devices.get(0).link());
        assertTrue(devices.get(1).canShutdown());
        assertTrue(devices.get(1).canSleep());
        assertNull(devices.get(1).link());
    }

    @Test
    void onlyWebLinksArePassedOn() {
        Map<String, Object> record = device("pc0000000000001", "PC", "online", null);
        record.put("link", "javascript:alert(1)");

        assertNull(UpSnapService.toDevices(List.of(record)).get(0).link());
    }

    @Test
    void overviewCountsDevicesByStatus() {
        Overview overview = UpSnapService.toOverview(UpSnapService.toDevices(List.of(
                device("a00000000000001", "A", "online", null),
                device("b00000000000001", "B", "offline", null),
                device("c00000000000001", "C", "pending", null),
                device("d00000000000001", "D", "online", null))));

        assertEquals(4, overview.devices());
        assertEquals(2, overview.online());
        assertEquals(1, overview.offline());
        assertEquals(1, overview.pending());
    }

    @Test
    void theExpiryIsReadFromTheToken() {
        String payload = Base64.getUrlEncoder().withoutPadding().encodeToString("{\"id\":\"x\",\"exp\":1794391200,\"type\":\"auth\"}".getBytes(StandardCharsets.UTF_8));

        assertEquals(1794391200L, UpSnapService.expiryOf("header." + payload + ".signature"));
        assertEquals(0, UpSnapService.expiryOf("not-a-token"));
        assertEquals(0, UpSnapService.expiryOf("header.%%%.signature"));
    }

    @Test
    void onlyKnownActionsOnPlainDeviceIdsAreSent() {
        UpSnapService service = new UpSnapService(null);

        assertThrows(IllegalStateException.class, () -> service.runAction(null, "delete", "pc0000000000001"));
        assertThrows(IllegalStateException.class, () -> service.runAction(null, "wake", "../collections/users"));
        assertThrows(IllegalStateException.class, () -> service.runAction(null, "wake", null));
    }
}
