package com.example.backend.application.service.integrations.netalertx;

import com.example.backend.application.dto.integrations.netalertx.NetAlertXDtos.Device;
import com.example.backend.application.dto.integrations.netalertx.NetAlertXDtos.Event;
import com.example.backend.application.dto.integrations.netalertx.NetAlertXDtos.Overview;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class NetAlertXServiceTest {
    private static Map<String, Object> device(String mac, String name, String vendor, int present, int isNew, int alertDown, int archived) {
        Map<String, Object> device = new HashMap<>();
        device.put("devMac", mac);
        device.put("devName", name);
        device.put("devVendor", vendor);
        device.put("devLastIP", "192.168.1." + mac.substring(mac.length() - 2));
        device.put("devPresentLastScan", present);
        device.put("devIsNew", isNew);
        device.put("devAlertDown", alertDown);
        device.put("devIsArchived", archived);
        device.put("devFirstConnection", "2026-11-23 17:58:03");
        device.put("devLastConnection", "2026-11-23 18:09:33");
        return device;
    }

    private static final List<Map<String, Object>> DEVICES = List.of(
            device("aa:bb:cc:00:00:10", "printer", "CANON INC.", 1, 0, 0, 0),
            device("aa:bb:cc:00:00:11", "(name not found)", "REALTEK SEMICONDUCTOR CORP.", 1, 1, 0, 0),
            device("aa:bb:cc:00:00:12", "nas", "Dell Inc.", 0, 0, 1, 0),
            device("aa:bb:cc:00:00:13", "old phone", "", 0, 0, 0, 1),
            device("aa:bb:cc:00:00:14", "laptop", "Intel Corporate", 0, 0, 0, 0));

    @Test
    void readsTheTotalsInTheirOrder() {
        Overview overview = NetAlertXService.toOverview(List.of(40L, 36L, 2L, 5L, 1L, 3L));

        assertEquals(40, overview.devices());
        assertEquals(36, overview.online());
        assertEquals(4, overview.offline());
        assertEquals(5, overview.newDevices());
        assertEquals(1, overview.down());
        assertEquals(2, overview.favorites());
        assertEquals(3, overview.archived());
    }

    @Test
    void listsDownThenNewThenOfflineDevicesAndLeavesArchivedOnesOut() {
        List<Device> devices = NetAlertXService.toDevices(DEVICES);

        assertEquals(List.of("nas", "REALTEK SEMICONDUCTOR CORP.", "laptop", "printer"), devices.stream().map(NetAlertXService::label).toList());
        Device unnamed = devices.get(1);
        assertNull(unnamed.name());
        assertTrue(unnamed.isNew());
        assertEquals(1795456683L, unnamed.firstSeen());
    }

    @Test
    void namesTheDeviceOfEachEventNewestFirst() {
        List<Event> events = NetAlertXService.toEvents(List.of(
                Map.of("eveDateTime", "2026-11-23 18:00:00", "eveEventType", "Connected", "eveMac", "aa:bb:cc:00:00:10", "eveIp", "192.168.1.10", "eveAdditionalInfo", ""),
                Map.of("eveDateTime", "2026-11-23 18:09:33", "eveEventType", "New Device", "eveMac", "aa:bb:cc:00:00:11", "eveIp", "192.168.1.11", "eveAdditionalInfo", "")),
                Map.of("aa:bb:cc:00:00:10", "printer"));

        assertEquals(List.of("New Device", "Connected"), events.stream().map(Event::type).toList());
        assertEquals("printer", events.get(1).device());
        assertNull(events.get(0).info());
    }

    @Test
    void readsTimesAsUtc() {
        assertEquals(0L, NetAlertXService.time("1970-01-01 00:00:00"));
        assertNull(NetAlertXService.time("yesterday"));
    }
}
