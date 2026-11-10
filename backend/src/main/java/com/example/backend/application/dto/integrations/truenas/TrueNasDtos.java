package com.example.backend.application.dto.integrations.truenas;

import java.util.List;

/** Response shapes for the TrueNAS widgets. Only fields the widgets show are exposed. */
public final class TrueNasDtos {
    private TrueNasDtos() {
    }

    public record SystemInfo(
            String hostname,
            String version,
            String state,
            String cpuModel,
            int cores,
            long memoryTotal,
            boolean eccMemory,
            long uptimeSeconds,
            List<Double> loadAverage,
            String manufacturer,
            String product
    ) {
    }

    public record LiveStats(
            double cpuPercent,
            Double cpuTemperature,
            long memoryTotal,
            long memoryAvailable,
            long arcSize,
            double diskReadRate,
            double diskWriteRate,
            double networkInRate,
            double networkOutRate
    ) {
    }

    public record History(
            List<Long> times,
            List<Double> cpu,
            List<Double> memoryUsed,
            List<Double> temperature,
            List<Double> networkIn,
            List<Double> networkOut,
            long memoryTotal
    ) {
    }

    public record ScanInfo(String function, String state, Long endTime, long errors, double percent) {
    }

    public record Pool(
            String name,
            String status,
            boolean healthy,
            boolean warning,
            long size,
            long allocated,
            long free,
            int fragmentation,
            long errors,
            int vdevs,
            int disks,
            ScanInfo lastScan,
            boolean system
    ) {
    }

    public record Device(String name, String status, long readErrors, long writeErrors, long checksumErrors) {
    }

    public record Vdev(String category, String type, String status, List<Device> devices) {
    }

    public record PoolDetails(Pool pool, List<Vdev> vdevs) {
    }

    public record Dataset(
            String name,
            String pool,
            String type,
            long used,
            long available,
            String compressionRatio,
            boolean encrypted,
            boolean locked
    ) {
    }

    public record Disk(String name, String model, String serial, long size, String type, String pool, Double temperature) {
    }

    public record DiskHealth(
            String name,
            String model,
            String pool,
            String status,
            long readErrors,
            long writeErrors,
            long checksumErrors,
            Double temperature,
            Double weekMaxTemperature
    ) {
    }

    public record Alert(String id, String level, String message, Long time, boolean dismissed) {
    }

    public record Service(String name, boolean running, boolean enabledAtBoot) {
    }

    public record Share(String protocol, String name, String path, boolean enabled, boolean readOnly, boolean locked) {
    }

    public record App(String name, String state, String version, boolean upgradeAvailable, boolean imageUpdatesAvailable) {
    }

    public record AppsOverview(String dockerStatus, String dockerDescription, List<App> apps) {
    }

    public record Guest(String name, String kind, String state, Integer vcpus, Long memoryBytes, boolean autostart) {
    }

    public record ProtectionTask(String kind, String name, boolean enabled, String state, Long lastRun, String schedule) {
    }

    public record NetworkInterface(
            String name,
            boolean linkUp,
            Integer speedMbps,
            List<String> addresses,
            Double inRate,
            Double outRate
    ) {
    }

    public record UpdateStatus(String currentVersion, String train, String newVersion, String releaseNotesUrl, String error) {
    }

    public record Job(long id, String name, String state, Double percent, Long started, Long finished, String error) {
    }

    public record BootEnvironment(String name, boolean active, boolean activatedForNextBoot, Long created, long used, boolean keep) {
    }
}
