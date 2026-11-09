package com.example.backend.application.dto.integrations.proxmox;

import java.util.List;

public record ProxmoxNodeDetailsDto(
        String name,
        boolean online,
        String pveVersion,
        String kernelVersion,
        String cpuModel,
        List<String> loadAverage,
        long swapUsed,
        long swapTotal
) {
}
