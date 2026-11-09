package com.example.backend.application.service.integrations.syncthing;

import com.example.backend.application.dto.integrations.syncthing.SyncthingDtos.Device;
import com.example.backend.application.dto.integrations.syncthing.SyncthingDtos.Endpoint;
import com.example.backend.application.dto.integrations.syncthing.SyncthingDtos.Folder;
import com.example.backend.application.dto.integrations.syncthing.SyncthingDtos.Overview;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

class SyncthingServiceTest {

    @Test
    void thisDeviceIsNotCountedAsARemoteOne() {
        Overview overview = SyncthingService.toOverview(
                Map.of("version", "v2.1.7"),
                Map.of("myID", "SELF", "uptime", 60),
                Map.of("connections", Map.of("OTHER", Map.of("connected", true)), "total", Map.of("inBytesTotal", 5, "outBytesTotal", 6)),
                3,
                List.of(Map.of("deviceID", "SELF"), Map.of("deviceID", "OTHER"), Map.of("deviceID", "THIRD"))
        );

        assertEquals(1, overview.devicesConnected());
        assertEquals(2, overview.devicesTotal());
        assertEquals(5, overview.received());
    }

    @Test
    void connectedDevicesComeFirstAndNeverSeenHasNoDate() {
        List<Device> devices = SyncthingService.toDevices(
                List.of(Map.of("deviceID", "SELF", "name", "me"), Map.of("deviceID", "AAA", "name", "away"), Map.of("deviceID", "BBB", "name", "online")),
                Map.of("myID", "SELF"),
                Map.of("connections", Map.of("BBB", Map.of("connected", true, "address", "1.2.3.4:22000", "inBytesTotal", 9))),
                Map.of("AAA", Map.of("lastSeen", "1970-01-01T00:00:00Z"))
        );

        assertEquals(List.of("online", "away"), devices.stream().map(Device::name).toList());
        assertEquals("1.2.3.4:22000", devices.get(0).address());
        assertNull(devices.get(1).lastSeen());
    }

    @Test
    void foldersAddUpBothKindsOfError() {
        Folder folder = SyncthingService.toFolder(Map.of("id", "abc", "label", ""), Map.of("state", "idle", "errors", 1, "pullErrors", 2));

        assertEquals("abc", folder.label());
        assertEquals(3, folder.errors());
    }

    @Test
    void anUnreadableFolderIsStillListed() {
        assertEquals("unknown", SyncthingService.toFolder(Map.of("id", "a", "label", "A"), Map.of()).state());
        assertEquals("paused", SyncthingService.toFolder(Map.of("id", "a", "label", "A", "paused", true), Map.of()).state());
    }

    @Test
    void failingEndpointsComeFirstAndRelayTokensAreHidden() {
        Map<String, Object> working = new HashMap<>();
        working.put("error", null);

        List<Endpoint> endpoints = SyncthingService.toEndpoints(Map.of(
                "connectionServiceStatus", Map.of("relay://1.2.3.4:22067/?id=SECRET", working),
                "discoveryStatus", Map.of("global", Map.of("error", "no such host"))
        ));

        assertEquals("global", endpoints.get(0).name());
        assertEquals("relay://1.2.3.4:22067/", endpoints.get(1).name());
    }

    @Test
    void noErrorsArriveAsNull() {
        Map<String, Object> none = new HashMap<>();
        none.put("errors", null);

        assertTrue(SyncthingService.toLogEntries(none).isEmpty());
    }

    @Test
    void updateStatusIsRead() {
        assertTrue(SyncthingService.toUpdate(Map.of("running", "v1", "latest", "v2", "newer", true)).newer());
        assertFalse(SyncthingService.toUpdate(Map.of("running", "v2", "latest", "v2", "newer", false)).managedExternally());
    }
}
