package com.example.backend.application.dto.integrations.unifi;

import java.util.List;

/** Response shapes for the UniFi Network widgets. */
public final class UnifiDtos {
    private UnifiDtos() {
    }

    /** One subsystem from UniFi's health view: wan, www, lan, wlan, vpn. Status is ok, warning, error or unknown. */
    public record Subsystem(String name, String status, long devices, long disconnected, Long users) {
    }

    public record Overview(String version, boolean updateAvailable, List<Subsystem> subsystems, long devices, long devicesOnline,
                           long clients, long wirelessClients) {
    }

    /**
     * A UniFi device (gateway, switch, access point). {@code state} is UniFi's: 1 connected, 0 disconnected,
     * 2 waiting for adoption, 4 upgrading, 5 provisioning, 6 heartbeat missed.
     */
    public record Device(String mac, String name, String model, String type, String ip, int state, String version, boolean upgradable,
                         Long uptime, Long clients, Double cpu, Double memory) {
    }

    /** {@code connection} is "wired" or the SSID of the wireless network. */
    public record Client(String mac, String name, String ip, String connection, Integer signal, Long uptime, Long received, Long sent) {
    }
}
