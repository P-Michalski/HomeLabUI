package com.example.backend.application.dto.integrations.scrutiny;

import java.util.List;

/** Response shapes for the Scrutiny widgets. */
public final class ScrutinyDtos {
    private ScrutinyDtos() {
    }

    public record Overview(long disks, long healthy, long failedSmart, long failedScrutiny, Long hottest, long hosts) {
    }

    /**
     * One disk. {@code status} is Scrutiny's flags: 0 passed, 1 failed by the drive's own SMART check, 2 failed by
     * Scrutiny's thresholds, 3 both. {@code lastSeen} is when the collector last sent data, in epoch seconds.
     */
    public record Disk(String id, String host, String device, String model, String serial, long capacity, String protocol,
                       int status, Long temperature, Long powerOnHours, Long lastSeen, String name) {
    }

    /** A SMART attribute that is not fine, or that Scrutiny marks as critical. */
    public record Attribute(String id, String name, Long value, Long worst, Long threshold, String raw, int status, boolean critical) {
    }

    public record Details(Disk disk, Long powerCycles, List<Attribute> attributes) {
    }
}
