package com.example.backend.application.service.agents.vulnerabilities;

import tools.jackson.databind.JsonNode;

import java.util.*;

/**
 * Reads OSV.dev vulnerability records (https://ossf.github.io/osv-schema/) for one Debian or Ubuntu package: whether a
 * fixed version exists for the host's release, how severe it is, and what to call it. Pure functions over the JSON.
 */
public final class OsvAnalysis {
    private OsvAnalysis() {
    }

    /** One vulnerability of a package. fixed is null when the release has no fix yet. */
    public record Finding(String id, String cve, Double score, String severity, String summary, String fixed, String urgency) {
    }

    /** A source package with vulnerabilities that have a fix. */
    public record PackageVulnerabilities(String source, String version, List<String> binaries, String fixed, Double maxScore,
                                         String severity, List<Finding> findings, int unfixed) {
    }

    /** What a scan of one host found. */
    public record Report(long checkedAt, String ecosystem, boolean supported, List<PackageVulnerabilities> packages,
                         int fixable, int unfixed, int critical, int high, String error) {
        public static Report unsupported(long checkedAt, String system) {
            return new Report(checkedAt, system, false, List.of(), 0, 0, 0, 0, null);
        }
    }

    /**
     * The OSV ecosystem of a host's release ("Debian:13", "Ubuntu:24.04:LTS"), or null for systems OSV has no
     * advisories for in this form.
     */
    public static String ecosystem(String id, String versionId) {
        if (id == null || versionId == null || versionId.isBlank()) return null;
        return switch (id) {
            case "debian" -> "Debian:" + versionId.split("\\.")[0];
            case "ubuntu" -> {
                String[] parts = versionId.split("\\.");
                boolean lts = parts.length == 2 && "04".equals(parts[1]) && Integer.parseInt(parts[0]) % 2 == 0;
                yield "Ubuntu:" + versionId + (lts ? ":LTS" : "");
            }
            default -> null;
        };
    }

    /**
     * The vulnerability as it concerns this package in this release; empty when it does not concern it, or when the
     * distribution marked it unimportant (no security impact on the packaged version).
     */
    public static Optional<Finding> finding(JsonNode vulnerability, String ecosystem, String source) {
        String fixed = null;
        String urgency = null;
        boolean concerns = false;
        for (JsonNode affected : vulnerability.path("affected")) {
            JsonNode pkg = affected.path("package");
            if (!ecosystem.equals(pkg.path("ecosystem").asString("")) || !source.equals(pkg.path("name").asString(""))) continue;
            concerns = true;
            String value = affected.path("ecosystem_specific").path("urgency").asString("");
            if (!value.isEmpty()) urgency = value;
            for (JsonNode range : affected.path("ranges")) {
                for (JsonNode event : range.path("events")) {
                    String version = event.path("fixed").asString("");
                    if (!version.isEmpty() && (fixed == null || DebianVersion.compare(version, fixed) > 0)) fixed = version;
                }
            }
        }
        if (!concerns || "unimportant".equalsIgnoreCase(urgency)) return Optional.empty();
        Double score = null;
        for (JsonNode severity : vulnerability.path("severity")) {
            Double value = Cvss.baseScore(severity.path("score").asString(""));
            if (value != null && (score == null || value > score)) score = value;
        }
        String id = vulnerability.path("id").asString("");
        String cve = cve(vulnerability, id);
        return Optional.of(new Finding(id, cve, score, Cvss.severity(score), summary(vulnerability), fixed, urgency));
    }

    private static String cve(JsonNode vulnerability, String id) {
        for (String field : List.of("upstream", "aliases")) {
            for (JsonNode alias : vulnerability.path(field)) {
                if (alias.asString("").startsWith("CVE-")) return alias.asString("");
            }
        }
        return id.startsWith("CVE-") ? id : id.replaceFirst("^DEBIAN-", "").replaceFirst("^UBUNTU-", "");
    }

    /** The summary, or the first sentence of the details, at most 200 characters. */
    static String summary(JsonNode vulnerability) {
        String text = vulnerability.path("summary").asString("");
        if (text.isBlank()) {
            text = vulnerability.path("details").asString("").replaceFirst("^Issue summary:\\s*", "").strip();
            int end = text.indexOf(". ");
            if (end > 0) text = text.substring(0, end + 1);
        }
        text = text.replaceAll("\\s+", " ").strip();
        return text.length() <= 200 ? text : text.substring(0, 197) + "...";
    }

    /** One package's findings: the fixable ones, worst first, and how many have no fix yet. */
    public static Optional<PackageVulnerabilities> summarize(String source, String version, List<String> binaries, List<Finding> findings) {
        List<Finding> fixable = findings.stream().filter(finding -> finding.fixed() != null)
                .sorted(Comparator.comparing((Finding finding) -> finding.score() == null ? -1 : finding.score()).reversed()
                        .thenComparing(Finding::cve))
                .toList();
        int unfixed = findings.size() - fixable.size();
        if (fixable.isEmpty()) return unfixed == 0 ? Optional.empty()
                : Optional.of(new PackageVulnerabilities(source, version, binaries, null, null, "UNKNOWN", List.of(), unfixed));
        String newest = fixable.stream().map(Finding::fixed).max(DebianVersion.ORDER).orElse(null);
        Double max = fixable.get(0).score();
        return Optional.of(new PackageVulnerabilities(source, version, binaries.stream().limit(5).toList(), newest, max, Cvss.severity(max),
                fixable.stream().limit(20).toList(), unfixed));
    }

    /** The host's report from its packages: the ones with fixes, worst first; counts include the others. */
    public static Report report(long checkedAt, String ecosystem, List<PackageVulnerabilities> all) {
        List<PackageVulnerabilities> withFixes = all.stream().filter(pkg -> pkg.fixed() != null)
                .sorted(Comparator.comparing((PackageVulnerabilities pkg) -> pkg.maxScore() == null ? -1 : pkg.maxScore()).reversed()
                        .thenComparing(PackageVulnerabilities::source))
                .toList();
        int fixable = withFixes.stream().mapToInt(pkg -> pkg.findings().size()).sum();
        int unfixed = all.stream().mapToInt(PackageVulnerabilities::unfixed).sum();
        int critical = (int) withFixes.stream().flatMap(pkg -> pkg.findings().stream()).filter(f -> "CRITICAL".equals(f.severity())).count();
        int high = (int) withFixes.stream().flatMap(pkg -> pkg.findings().stream()).filter(f -> "HIGH".equals(f.severity())).count();
        return new Report(checkedAt, ecosystem, true, withFixes, fixable, unfixed, critical, high, null);
    }
}
