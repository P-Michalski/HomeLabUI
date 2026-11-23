package com.example.backend.application.dto.integrations.netalertx;

/** Response shapes for the NetAlertX widgets. */
public final class NetAlertXDtos {
    private NetAlertXDtos() {
    }

    /**
     * Counts of the devices NetAlertX knows.
     *
     * @param down devices that are offline and set to raise an alert when they are
     */
    public record Overview(long devices, long online, long offline, long newDevices, long down, long favorites, long archived) {
    }

    /**
     * One device on the network. Times are seconds since 1970.
     *
     * @param name      the name NetAlertX found or was given, or null when it found none
     * @param isNew     not yet marked as known
     * @param alertDown NetAlertX raises an alert when this device goes offline
     */
    public record Device(String mac, String name, String ip, String vendor, String type, boolean online, boolean isNew,
                         boolean favorite, boolean alertDown, Long firstSeen, Long lastSeen) {
    }

    /** One event: Connected, Disconnected, New Device, Down, IP Changed... */
    public record Event(Long at, String type, String mac, String ip, String device, String info) {
    }
}
