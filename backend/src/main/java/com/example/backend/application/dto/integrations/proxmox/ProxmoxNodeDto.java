package com.example.backend.application.dto.integrations.proxmox;

public record ProxmoxNodeDto(
        String name,
        boolean online,
        double cpuUsage,
        int cpuCount,
        long memoryUsed,
        long memoryTotal,
        long diskUsed,
        long diskTotal,
        long uptimeSeconds
) {
}
