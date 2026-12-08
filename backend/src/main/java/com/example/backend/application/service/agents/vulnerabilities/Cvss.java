package com.example.backend.application.service.agents.vulnerabilities;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.HashMap;
import java.util.Map;

/**
 * The base score of a CVSS 3.0 or 3.1 vector ("CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:U/C:H/I:H/A:H" is 8.8), by the formula
 * of the CVSS 3.1 specification, section 7. OSV gives vectors, not scores.
 */
public final class Cvss {
    private Cvss() {
    }

    /** The score from 0.0 to 10.0, or null for a vector that is not CVSS 3. */
    public static Double baseScore(String vector) {
        if (vector == null || !(vector.startsWith("CVSS:3.0/") || vector.startsWith("CVSS:3.1/"))) return null;
        Map<String, String> metrics = new HashMap<>();
        for (String part : vector.substring(9).split("/")) {
            String[] pair = part.split(":", 2);
            if (pair.length == 2) metrics.put(pair[0], pair[1]);
        }
        try {
            boolean changed = "C".equals(metrics.get("S"));
            double av = switch (metrics.get("AV")) { case "N" -> 0.85; case "A" -> 0.62; case "L" -> 0.55; case "P" -> 0.2; default -> throw new IllegalArgumentException(); };
            double ac = switch (metrics.get("AC")) { case "L" -> 0.77; case "H" -> 0.44; default -> throw new IllegalArgumentException(); };
            double pr = switch (metrics.get("PR")) {
                case "N" -> 0.85;
                case "L" -> changed ? 0.68 : 0.62;
                case "H" -> changed ? 0.5 : 0.27;
                default -> throw new IllegalArgumentException();
            };
            double ui = switch (metrics.get("UI")) { case "N" -> 0.85; case "R" -> 0.62; default -> throw new IllegalArgumentException(); };
            double c = impact(metrics.get("C"));
            double i = impact(metrics.get("I"));
            double a = impact(metrics.get("A"));
            double iss = 1 - (1 - c) * (1 - i) * (1 - a);
            double impact = changed ? 7.52 * (iss - 0.029) - 3.25 * Math.pow(iss - 0.02, 15) : 6.42 * iss;
            double exploitability = 8.22 * av * ac * pr * ui;
            if (impact <= 0) return 0.0;
            double score = changed ? Math.min(1.08 * (impact + exploitability), 10) : Math.min(impact + exploitability, 10);
            return roundUp(score);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private static double impact(String value) {
        return switch (value) { case "H" -> 0.56; case "L" -> 0.22; case "N" -> 0; default -> throw new IllegalArgumentException(); };
    }

    /** "Roundup" of the specification: the smallest number with one decimal that is not below the input. */
    static double roundUp(double value) {
        long scaled = Math.round(value * 100_000);
        if (scaled % 10_000 == 0) return scaled / 100_000.0;
        return new BigDecimal(Math.floor(scaled / 10_000.0) + 1).divide(BigDecimal.TEN, 1, RoundingMode.UNNECESSARY).doubleValue();
    }

    /** NONE, LOW, MEDIUM, HIGH or CRITICAL, by the bands of the specification; UNKNOWN without a score. */
    public static String severity(Double score) {
        if (score == null) return "UNKNOWN";
        if (score == 0) return "NONE";
        if (score < 4) return "LOW";
        if (score < 7) return "MEDIUM";
        if (score < 9) return "HIGH";
        return "CRITICAL";
    }
}
