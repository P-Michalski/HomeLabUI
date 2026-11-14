package com.example.backend.application.dto.integrations.nut;

import java.util.List;

/** Response shapes for the NUT (Network UPS Tools) widgets. */
public final class NutDtos {
    private NutDtos() {
    }

    /**
     * One UPS. {@code status} holds NUT's status flags, such as OL (on line power), OB (on battery), LB (low battery),
     * RB (replace battery), CHRG or OVER. Numbers are null when the UPS does not report them.
     *
     * @param runtime seconds left on battery
     */
    public record Ups(String name, String description, String manufacturer, String model, List<String> status,
                      Double charge, Long runtime, Double load, Double inputVoltage, Double outputVoltage,
                      Double batteryVoltage, Double temperature, Double nominalPower, String testResult) {
    }

    /** One UPS with every variable it reports, for the details widget. */
    public record UpsDetails(Ups ups, List<Variable> variables) {
    }

    public record Variable(String name, String value) {
    }
}
