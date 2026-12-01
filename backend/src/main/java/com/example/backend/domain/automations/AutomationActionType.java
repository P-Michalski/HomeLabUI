package com.example.backend.domain.automations;

/** What an automation can do. All but NOTIFY act on an integration, like the matching widget buttons. */
public enum AutomationActionType {
    /** Sends a message to the owner's notification channels. */
    NOTIFY,
    /** Starts, shuts down, stops or restarts a Proxmox VM or container. */
    PROXMOX_GUEST_POWER,
    /** Wakes, shuts down, restarts or puts to sleep a device through UpSnap. */
    UPSNAP_POWER,
    /** Starts, stops or restarts a Docker container through Portainer. */
    PORTAINER_CONTAINER,
    /** Turns Pi-hole blocking off for a while, or back on. */
    PIHOLE_BLOCKING,
    /** Runs, turns on or turns off a Home Assistant automation. */
    HOME_ASSISTANT_AUTOMATION,
    /** Starts, stops or restarts a systemd service on a host with the HomeLabUI agent, if the host allows it. */
    AGENT_SERVICE,
    /** Starts, stops or restarts a Docker container on a host with the HomeLabUI agent, if the host allows it. */
    AGENT_CONTAINER
}
