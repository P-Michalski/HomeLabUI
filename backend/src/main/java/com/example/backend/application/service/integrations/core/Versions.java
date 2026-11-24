package com.example.backend.application.service.integrations.core;

/** Comparing version numbers such as "1.6.2" or "v0.27.1" as services report them. */
public final class Versions {
    private Versions() {
    }

    /**
     * Whether the candidate is newer than the current version, comparing numbers part by part ("1.10" after "1.9").
     * A development build that is ahead of the latest release is not "older" than it.
     */
    public static boolean isNewer(String candidate, String current) {
        if (candidate == null || current == null || candidate.isBlank() || current.isBlank()) return false;
        String[] a = candidate.trim().replaceFirst("^v", "").split("[.-]");
        String[] b = current.trim().replaceFirst("^v", "").split("[.-]");
        for (int i = 0; i < Math.max(a.length, b.length); i++) {
            int x = i < a.length ? number(a[i]) : 0;
            int y = i < b.length ? number(b[i]) : 0;
            if (x != y) return x > y;
        }
        return false;
    }

    private static int number(String part) {
        String digits = part.replaceAll("\\D.*$", "");
        try {
            return digits.isEmpty() ? 0 : Integer.parseInt(digits);
        } catch (NumberFormatException e) {
            return 0;
        }
    }
}
