package com.example.backend.application.service.releases;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A release version, "1.2.3" or "1.2.3-rc.1" (an optional leading "v" is dropped), ordered by semver.org rules:
 * numbers first, and a pre-release before the release it leads to.
 */
public record SemanticVersion(int major, int minor, int patch, String preRelease) implements Comparable<SemanticVersion> {
    private static final Pattern FORMAT = Pattern.compile("^v?(\\d+)\\.(\\d+)\\.(\\d+)(?:-([0-9A-Za-z.-]+))?(?:\\+[0-9A-Za-z.-]+)?$");

    /** Empty for builds that are not releases, such as "dev" or "src-1a2b3c". */
    public static Optional<SemanticVersion> parse(String text) {
        if (text == null) return Optional.empty();
        Matcher match = FORMAT.matcher(text.trim());
        if (!match.matches()) return Optional.empty();
        try {
            return Optional.of(new SemanticVersion(Integer.parseInt(match.group(1)), Integer.parseInt(match.group(2)),
                    Integer.parseInt(match.group(3)), match.group(4)));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    @Override
    public int compareTo(SemanticVersion other) {
        if (major != other.major) return Integer.compare(major, other.major);
        if (minor != other.minor) return Integer.compare(minor, other.minor);
        if (patch != other.patch) return Integer.compare(patch, other.patch);
        if (preRelease == null || other.preRelease == null) {
            return preRelease == null ? (other.preRelease == null ? 0 : 1) : -1;
        }
        String[] mine = preRelease.split("\\.");
        String[] theirs = other.preRelease.split("\\.");
        for (int i = 0; i < Math.min(mine.length, theirs.length); i++) {
            boolean myNumber = mine[i].matches("\\d+");
            boolean theirNumber = theirs[i].matches("\\d+");
            int result = myNumber && theirNumber ? Long.compare(Long.parseLong(mine[i]), Long.parseLong(theirs[i]))
                    : myNumber ? -1 : theirNumber ? 1 : mine[i].compareTo(theirs[i]);
            if (result != 0) return result;
        }
        return Integer.compare(mine.length, theirs.length);
    }

    @Override
    public String toString() {
        return major + "." + minor + "." + patch + (preRelease == null ? "" : "-" + preRelease);
    }
}
