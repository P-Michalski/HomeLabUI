package com.example.backend.application.dto.integrations.proxmox;

public record ProxmoxClusterOverviewDto(
        String clusterName,
        boolean quorate,
        int nodesOnline,
        int nodesTotal,
        int vmsRunning,
        int vmsTotal,
        int containersRunning,
        int containersTotal,
        // Share of the CPU capacity of online nodes in use, from 0 to 1.
        double cpuUsage,
        long memoryUsed,
        long memoryTotal
) {
}
