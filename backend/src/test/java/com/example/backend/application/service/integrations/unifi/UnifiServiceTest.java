package com.example.backend.application.service.integrations.unifi;

import com.example.backend.application.dto.integrations.unifi.UnifiDtos.Client;
import com.example.backend.application.dto.integrations.unifi.UnifiDtos.Device;
import com.example.backend.application.dto.integrations.unifi.UnifiDtos.Overview;
import com.example.backend.domain.integrations.integration.Integration;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class UnifiServiceTest {
    @Test
    void theOverviewCombinesHealthSystemInfoDevicesAndClients() {
        Overview overview = UnifiService.toOverview(
                Map.of("version", "10.6.109", "update_available", false),
                List.of(Map.of("subsystem", "wlan", "status", "ok", "num_adopted", 2, "num_disconnected", 0, "num_user", 7),
                        Map.of("subsystem", "wan", "status", "unknown")),
                List.of(UnifiService.toDevice(Map.of("mac", "aa:bb:cc:dd:ee:01", "name", "AP", "state", 1)),
                        UnifiService.toDevice(Map.of("mac", "aa:bb:cc:dd:ee:02", "name", "Switch", "state", 0))),
                List.of(UnifiService.toClient(Map.of("mac", "11:22:33:44:55:66", "hostname", "laptop", "is_wired", false, "essid", "Home"))));

        assertEquals("10.6.109", overview.version());
        assertEquals(2, overview.subsystems().get(0).devices());
        assertEquals(7L, overview.subsystems().get(0).users());
        assertEquals(0, overview.subsystems().get(1).devices());
        assertEquals(1, overview.devicesOnline());
        assertEquals(1, overview.wirelessClients());
    }

    @Test
    void devicesAndClientsAreRead() {
        Device device = UnifiService.toDevice(Map.of("mac", "aa:bb:cc:dd:ee:01", "model", "U6LR", "type", "uap", "state", 1,
                "version", "6.6.77", "upgradable", true, "num_sta", 12, "system-stats", Map.of("cpu", "3.2", "mem", "41.5")));
        Client wired = UnifiService.toClient(Map.of("mac", "11:22:33:44:55:66", "ip", "192.168.1.20", "is_wired", true,
                "wired-rx_bytes", 1000, "wired-tx_bytes", 2000, "signal", -50));
        Client wireless = UnifiService.toClient(Map.of("mac", "11:22:33:44:55:77", "name", "Phone", "is_wired", false, "signal", -61, "rx_bytes", 5));

        assertEquals("aa:bb:cc:dd:ee:01", device.name());
        assertTrue(device.upgradable());
        assertEquals(3.2, device.cpu());
        assertEquals("11:22:33:44:55:66", wired.name());
        assertEquals("wired", wired.connection());
        assertNull(wired.signal());
        assertEquals(1000L, wired.received());
        assertEquals("wireless", wireless.connection());
        assertEquals(-61, wireless.signal());
    }

    @Test
    void cookiesFromTheSignInAreJoinedAndEmptyOnesDropped() {
        assertEquals("unifises=abc; csrf_token=xyz", UnifiService.cookies(List.of("unifises=abc; Path=/; Secure", "csrf_token=xyz; Path=/", "TOKEN=; Max-Age=0")));
        assertEquals("", UnifiService.cookies(null));
    }

    @Test
    void theSiteNameAndMacAddressesAreChecked() {
        assertEquals("default", UnifiService.site(Integration.builder().settings(Map.of()).build()));
        assertEquals("office", UnifiService.site(Integration.builder().settings(Map.of("site", "office")).build()));
        assertThrows(IllegalStateException.class, () -> UnifiService.site(Integration.builder().settings(Map.of("site", "../x")).build()));
        assertThrows(IllegalStateException.class, () -> new UnifiService(null).restartDevice(Integration.builder().build(), "not-a-mac"));
        UnifiService.Session session = UnifiService.Session.decode(new UnifiService.Session("/proxy/network", "TOKEN=a", "t1").encode());
        assertEquals("/proxy/network", session.prefix());
        assertEquals("t1", session.csrf());
        assertFalse(UnifiService.Session.decode(new UnifiService.Session("", "unifises=a", null).encode()).prefix().length() > 0);
    }
}
