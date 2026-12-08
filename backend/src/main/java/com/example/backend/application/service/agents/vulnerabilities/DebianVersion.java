package com.example.backend.application.service.agents.vulnerabilities;

import java.util.Comparator;

/**
 * Debian package versions ("[epoch:]upstream[-revision]") compared the way dpkg compares them, so the newest of
 * several fixed versions can be picked. See deb-version(7).
 */
public final class DebianVersion {
    private DebianVersion() {
    }

    public static final Comparator<String> ORDER = DebianVersion::compare;

    public static int compare(String a, String b) {
        Parts left = Parts.of(a);
        Parts right = Parts.of(b);
        if (left.epoch != right.epoch) return Long.compare(left.epoch, right.epoch);
        int upstream = compareFragment(left.upstream, right.upstream);
        return upstream != 0 ? upstream : compareFragment(left.revision, right.revision);
    }

    private record Parts(long epoch, String upstream, String revision) {
        static Parts of(String version) {
            String rest = version.trim();
            long epoch = 0;
            int colon = rest.indexOf(':');
            if (colon > 0) {
                try {
                    epoch = Long.parseLong(rest.substring(0, colon));
                    rest = rest.substring(colon + 1);
                } catch (NumberFormatException ignored) {
                    // Not an epoch: the colon is part of the version.
                }
            }
            int dash = rest.lastIndexOf('-');
            return dash >= 0 ? new Parts(epoch, rest.substring(0, dash), rest.substring(dash + 1)) : new Parts(epoch, rest, "0");
        }
    }

    /** dpkg's verrevcmp: non-digit parts by a modified ASCII order, digit parts as numbers, alternately. */
    private static int compareFragment(String a, String b) {
        int i = 0;
        int j = 0;
        while (i < a.length() || j < b.length()) {
            int firstDiff = 0;
            while ((i < a.length() && !isDigit(a, i)) || (j < b.length() && !isDigit(b, j))) {
                int ac = order(a, i);
                int bc = order(b, j);
                if (ac != bc) return Integer.signum(ac - bc);
                i++;
                j++;
            }
            while (i < a.length() && a.charAt(i) == '0') i++;
            while (j < b.length() && b.charAt(j) == '0') j++;
            while (isDigit(a, i) && isDigit(b, j)) {
                if (firstDiff == 0) firstDiff = a.charAt(i) - b.charAt(j);
                i++;
                j++;
            }
            if (isDigit(a, i)) return 1;
            if (isDigit(b, j)) return -1;
            if (firstDiff != 0) return Integer.signum(firstDiff);
        }
        return 0;
    }

    private static boolean isDigit(String text, int index) {
        return index < text.length() && Character.isDigit(text.charAt(index));
    }

    /** The end and digits are 0; "~" sorts before them, letters after, other characters after letters. */
    private static int order(String text, int index) {
        if (index >= text.length()) return 0;
        char c = text.charAt(index);
        if (Character.isDigit(c)) return 0;
        if (Character.isLetter(c)) return c;
        if (c == '~') return -1;
        return c + 256;
    }
}
