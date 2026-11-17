package com.example.backend.application.service.integrations.unifi;

import com.example.backend.application.service.map.Topology;
import com.example.backend.application.service.map.Topology.Item;
import com.example.backend.application.service.map.Topology.Kind;
import com.example.backend.application.service.map.Topology.Status;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class UnifiTopologyTest {
    @Test
    void wiresDevicesToTheirUplinkAndClientsToTheirAccessPointOrSwitch() {
        Topology topology = UnifiService.toTopology(List.of(
                        Map.of("mac", "aa:aa:aa:aa:aa:01", "name", "Gateway", "type", "ugw", "state", 1, "ip", "192.168.1.1"),
                        Map.of("mac", "aa:aa:aa:aa:aa:02", "name", "AP", "type", "uap", "state", 0, "uplink", Map.of("uplink_mac", "AA:AA:AA:AA:AA:01"))),
                List.of(Map.of("mac", "bb:bb:bb:bb:bb:01", "hostname", "laptop", "ip", "192.168.1.40", "is_wired", false, "essid", "Home", "signal", -60,
                                "ap_mac", "aa:aa:aa:aa:aa:02"),
                        Map.of("mac", "bb:bb:bb:bb:bb:02", "name", "server", "ip", "192.168.1.197", "is_wired", true, "sw_mac", "aa:aa:aa:aa:aa:01")));

        List<Item> items = topology.items();
        assertThat(items).extracting(Item::kind).containsExactly(Kind.NETWORK_DEVICE, Kind.NETWORK_DEVICE, Kind.CLIENT, Kind.CLIENT);
        assertThat(items.get(0).parent()).isNull();
        assertThat(items.get(1).parent()).isEqualTo("device/aa:aa:aa:aa:aa:01");
        assertThat(items.get(1).status()).isEqualTo(Status.ERROR);
        assertThat(items.get(2).parent()).isEqualTo("device/aa:aa:aa:aa:aa:02");
        assertThat(items.get(2).facts()).containsEntry("connection", "Home");
        assertThat(items.get(3).parent()).isEqualTo("device/aa:aa:aa:aa:aa:01");
        assertThat(items.get(3).facts()).containsEntry("connection", "wired");
    }
}
