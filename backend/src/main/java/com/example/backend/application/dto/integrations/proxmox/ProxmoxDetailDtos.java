package com.example.backend.application.dto.integrations.proxmox;

import java.util.List;

/** Response shapes for the detailed Proxmox widgets. */
public final class ProxmoxDetailDtos {
    private ProxmoxDetailDtos() {
    }

    public record HistoryPoint(
            long time,
            double cpu,
            long memoryUsed,
            long memoryTotal,
            double netIn,
            double netOut,
            double diskRead,
            double diskWrite,
            double loadAverage,
            double ioWait
    ) {
    }

    public record NodeStats(
            String name,
            long uptimeSeconds,
            double cpuUsage,
            String cpuModel,
            int cpuThreads,
            long memoryUsed,
            long memoryTotal,
            long swapUsed,
            long swapTotal,
            long rootUsed,
            long rootTotal,
            List<String> loadAverage,
            double ioWait,
            String pveVersion,
            String kernelVersion,
            List<HistoryPoint> history
    ) {
    }

    public record GuestStats(
            long vmid,
            String name,
            String type,
            String node,
            String status,
            long uptimeSeconds,
            double cpuUsage,
            int cpuCount,
            long memoryUsed,
            long memoryTotal,
            long diskUsed,
            long diskTotal,
            long netIn,
            long netOut,
            long diskRead,
            long diskWrite,
            String tags,
            List<HistoryPoint> history
    ) {
    }

    /** What one node returned, or {@code available = false} when it could not be asked. */
    public record NodeItems<T>(String node, boolean available, List<T> items) {
    }

    public record PhysicalDisk(String device, String model, String type, long size, String health, Integer lifeLeft) {
    }

    public record NodeService(String name, String description, String state, boolean enabled) {
    }

    public record NetworkInterface(String name, String type, boolean active, String address, String gateway, String ports) {
    }

    public record Snapshot(String name, String description, Long time, String parent) {
    }

    public record ConfigEntry(String key, String value) {
    }

    public record NodeUpdates(String node, boolean available, int total, int proxmoxPackages) {
    }

    public record LogEntry(long time, String node, String user, String tag, String message, int priority) {
    }

    public record BackupJob(String id, boolean enabled, String schedule, String storage, String target, String comment) {
    }

    public record UncoveredGuest(long vmid, String name, String type) {
    }

    public record BackupOverview(List<BackupJob> jobs, List<UncoveredGuest> uncoveredGuests) {
    }

    public record ZfsPool(String node, String name, String health, long allocated, long size, int fragmentation) {
    }

    public record HaEntry(String id, String type, String status, String node) {
    }
}
