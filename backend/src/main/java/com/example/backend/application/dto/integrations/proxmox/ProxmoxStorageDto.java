package com.example.backend.application.dto.integrations.proxmox;

public record ProxmoxStorageDto(
        String name,
        // Null for shared storage, which is the same on every node.
        String node,
        String type,
        boolean available,
        long used,
        long total
) {
}
