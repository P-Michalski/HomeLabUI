package com.example.backend.application.dto.integrations.netdata;

/** Response shapes for the Netdata widgets. */
public final class NetdataDtos {
    private NetdataDtos() {
    }

    public record Overview(String host, String version, double cpuPercent, double memoryPercent, double memoryUsedMib, double memoryTotalMib, double load, long cores, long uptimeSeconds, long warnings, long critical) {
    }

    public record Alarm(String name, String chart, String status, String value, String info, Long since) {
    }

    public record Throughput(double networkReceive, double networkSend, double diskRead, double diskWrite) {
    }

    public record DiskSpace(String mount, double usedGib, double totalGib) {
    }
}
