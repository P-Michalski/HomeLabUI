package com.example.backend.application.dto.integrations.glances;

/** Response shapes for the Glances widgets. */
public final class GlancesDtos {
    private GlancesDtos() {
    }

    public record Overview(
            String hostname,
            String system,
            String version,
            double cpuPercent,
            double memoryPercent,
            long memoryUsed,
            long memoryTotal,
            double load,
            long cores,
            Long uptimeSeconds
    ) {
    }

    public record FileSystem(String mount, String device, String type, long used, long total, double percent) {
    }

    public record NetworkInterface(String name, double receiveRate, double sendRate) {
    }

    public record Container(String name, String image, String status, Double cpuPercent, Long memoryUsed, String uptime) {
    }

    public record Process(String name, long pid, String user, double cpuPercent, double memoryPercent) {
    }

    public record Sensor(String name, String type, double value, String unit) {
    }
}
