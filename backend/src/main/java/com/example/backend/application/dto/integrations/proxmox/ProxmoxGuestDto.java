package com.example.backend.application.dto.integrations.proxmox;

public record ProxmoxGuestDto(
        long vmid,
        String name,
        String type,
        String node,
        String status,
        double cpuUsage,
        long memoryUsed,
        long memoryTotal,
        long uptimeSeconds
) {
}
