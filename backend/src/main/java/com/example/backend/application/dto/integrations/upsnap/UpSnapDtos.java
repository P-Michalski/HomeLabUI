package com.example.backend.application.dto.integrations.upsnap;

import java.util.List;

/** Response shapes for the UpSnap widgets. Wake and shutdown commands and Wake-on-LAN passwords are never included. */
public final class UpSnapDtos {
    private UpSnapDtos() {
    }

    public record Overview(long devices, long online, long offline, long pending) {
    }

    /** A port UpSnap checks on the device, and whether it answered the last check. */
    public record Port(String name, long number, boolean open) {
    }

    /**
     * One device. {@code status} is UpSnap's own: online, offline or pending (while it wakes or shuts down).
     * {@code canShutdown} and {@code canSleep} tell whether UpSnap has a shutdown command or Sleep-on-LAN set up for it.
     */
    public record Device(String id, String name, String ip, String mac, String status, String link, List<String> groups,
                         List<Port> ports, boolean canShutdown, boolean canSleep) {
    }
}
