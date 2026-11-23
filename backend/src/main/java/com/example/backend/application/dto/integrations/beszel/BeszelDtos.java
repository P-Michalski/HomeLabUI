package com.example.backend.application.dto.integrations.beszel;

import java.util.List;

/** Response shapes for the Beszel widgets. */
public final class BeszelDtos {
    private BeszelDtos() {
    }

    public record Overview(long systems, long up, long down, long paused, long pending, double averageCpu, Double highestMemory,
                           String highestMemorySystem, long alertsTriggered, String hubVersion) {
    }

    /**
     * One monitored machine.
     *
     * @param status Beszel's own: up, down, paused or pending
     * @param load   the 1, 5 and 15 minute load averages, when the agent reports them
     */
    public record SystemInfo(String id, String name, String host, String status, Double cpu, Double memory, Double disk,
                             Long uptimeSeconds, List<Double> load, String agentVersion, boolean outdatedAgent) {
    }

    /** One container on one machine, from the latest sample. Memory in MB. */
    public record Container(String system, String name, double cpu, double memoryMb) {
    }

    /**
     * One alert rule.
     *
     * @param name  what it watches: Status, CPU, Memory, Disk, Temperature, Bandwidth...
     * @param value the threshold, in the unit of what it watches
     */
    public record Alert(String system, String name, Double value, int minutes, boolean triggered) {
    }
}
