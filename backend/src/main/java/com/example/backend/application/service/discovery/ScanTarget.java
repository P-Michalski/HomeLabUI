package com.example.backend.application.service.discovery;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The addresses a scan looks at: one IPv4 address, a CIDR block (192.168.1.0/24) or a range (192.168.1.10-40 or
 * 192.168.1.10-192.168.1.40). Only private networks are allowed (RFC 1918 and the 100.64.0.0/10 range Tailscale
 * uses), and at most 1024 addresses, so the scanner cannot be pointed at the internet or flood a big network.
 */
public record ScanTarget(String text, List<String> addresses) {
    public static final int MAX_ADDRESSES = 1024;

    private static final Pattern IP = Pattern.compile("(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})\\.(\\d{1,3})");
    private static final Pattern CIDR = Pattern.compile("(" + IP.pattern() + ")/(\\d{1,2})");
    private static final Pattern RANGE = Pattern.compile("(" + IP.pattern() + ")\\s*-\\s*(\\d{1,3}(?:\\.\\d{1,3}){0,3})");

    public static ScanTarget parse(String input) {
        String text = input == null ? "" : input.trim();
        long first;
        long last;
        Matcher matcher;
        if ((matcher = CIDR.matcher(text)).matches()) {
            int prefix = Integer.parseInt(matcher.group(6));
            if (prefix < 22 || prefix > 32) {
                throw new IllegalArgumentException("Use a network of at most 1024 addresses (/22 to /32).");
            }
            long base = toLong(matcher.group(1));
            long mask = prefix == 0 ? 0 : (0xFFFFFFFFL << (32 - prefix)) & 0xFFFFFFFFL;
            first = base & mask;
            last = first + (1L << (32 - prefix)) - 1;
            // Network and broadcast addresses are not hosts, except in /31 and /32.
            if (prefix <= 30) {
                first++;
                last--;
            }
        } else if ((matcher = RANGE.matcher(text)).matches()) {
            first = toLong(matcher.group(1));
            String end = matcher.group(6);
            if (end.contains(".")) {
                String[] startParts = matcher.group(1).split("\\.");
                String[] endParts = end.split("\\.");
                // A shortened end keeps the start's first parts: 10.0.0.5-1.20 means 10.0.1.20.
                String[] full = startParts.clone();
                System.arraycopy(endParts, 0, full, 4 - endParts.length, endParts.length);
                last = toLong(String.join(".", full));
            } else {
                last = (first & 0xFFFFFF00L) | octet(end);
            }
        } else if (IP.matcher(text).matches()) {
            first = toLong(text);
            last = first;
        } else {
            throw new IllegalArgumentException("Enter an address, a network such as 192.168.1.0/24 or a range such as 192.168.1.10-50.");
        }
        if (last < first) throw new IllegalArgumentException("The range ends before it starts.");
        if (last - first + 1 > MAX_ADDRESSES) {
            throw new IllegalArgumentException("Use at most " + MAX_ADDRESSES + " addresses.");
        }
        if (!isPrivate(first) || !isPrivate(last) || !samePrivateNetwork(first, last)) {
            throw new IllegalArgumentException("Only private networks can be scanned (10.x, 172.16-31.x, 192.168.x, 100.64-127.x).");
        }
        List<String> addresses = new ArrayList<>();
        for (long address = first; address <= last; address++) addresses.add(toText(address));
        return new ScanTarget(text, List.copyOf(addresses));
    }

    static boolean isPrivate(long address) {
        return network(address) != -1;
    }

    private static boolean samePrivateNetwork(long first, long last) {
        return network(first) == network(last);
    }

    /** Which private block an address is in, or -1. */
    private static int network(long address) {
        if ((address & 0xFF000000L) == 0x0A000000L) return 0;            // 10.0.0.0/8
        if ((address & 0xFFF00000L) == 0xAC100000L) return 1;            // 172.16.0.0/12
        if ((address & 0xFFFF0000L) == 0xC0A80000L) return 2;            // 192.168.0.0/16
        if ((address & 0xFFC00000L) == 0x64400000L) return 3;            // 100.64.0.0/10
        return -1;
    }

    private static long toLong(String ip) {
        Matcher matcher = IP.matcher(ip.trim());
        if (!matcher.matches()) throw new IllegalArgumentException("Not an IPv4 address: " + ip);
        long value = 0;
        for (int i = 1; i <= 4; i++) value = (value << 8) | octet(matcher.group(i));
        return value;
    }

    private static int octet(String text) {
        int value = Integer.parseInt(text);
        if (value > 255) throw new IllegalArgumentException("Not an IPv4 address part: " + text);
        return value;
    }

    static String toText(long address) {
        return ((address >> 24) & 0xFF) + "." + ((address >> 16) & 0xFF) + "." + ((address >> 8) & 0xFF) + "." + (address & 0xFF);
    }
}
