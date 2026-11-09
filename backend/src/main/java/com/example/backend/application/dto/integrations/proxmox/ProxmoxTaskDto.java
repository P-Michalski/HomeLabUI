package com.example.backend.application.dto.integrations.proxmox;

public record ProxmoxTaskDto(
        String id,
        String type,
        String target,
        String node,
        String user,
        // RUNNING, OK, WARNING or FAILED.
        String result,
        String message,
        long startTime,
        Long endTime
) {
}
