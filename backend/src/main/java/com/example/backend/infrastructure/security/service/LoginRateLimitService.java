package com.example.backend.infrastructure.security.service;

import com.example.backend.infrastructure.exception.RateLimitExceededException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.InetAddress;
import java.net.UnknownHostException;
import java.time.Duration;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Allows five login attempts per minute from one address.
 *
 * Behind a reverse proxy every request comes from the proxy, so the client's address is taken from
 * X-Forwarded-For, but only when the request really comes from a trusted proxy (app.security.trusted-proxies,
 * loopback by default). The header is then read from the right, because a client can put anything at its
 * start; the first address that is not a trusted proxy is the client. Without that, an attacker could send a
 * different made-up address with every attempt and never run out of tries.
 *
 * Trusted proxies are single addresses or networks in CIDR notation (e.g. {@code 172.16.0.0/12}), so a proxy in a
 * container network whose address changes with every restart can still be trusted.
 */
@Service
public class LoginRateLimitService {
    private final Map<String, Bucket> cache = new ConcurrentHashMap<>();
    private final List<Network> trustedProxies;

    public LoginRateLimitService(@Value("${app.security.trusted-proxies:127.0.0.1,::1}") String trustedProxies) {
        this.trustedProxies = Arrays.stream(trustedProxies.split(","))
                .map(String::trim)
                .filter(address -> !address.isEmpty())
                .map(Network::parse)
                .toList();
    }

    /** Only literal addresses are parsed, so no text from a header ever causes a DNS lookup. */
    private static final Pattern LITERAL_ADDRESS = Pattern.compile("^[0-9A-Fa-f:.]+$");

    static InetAddress literal(String address) {
        if (address == null || address.isEmpty() || address.length() > 45 || !LITERAL_ADDRESS.matcher(address).matches()) return null;
        try {
            return InetAddress.getByName(address);
        } catch (UnknownHostException e) {
            return null;
        }
    }

    /** One trusted address or network: the address bytes and how many leading bits must match. */
    record Network(byte[] address, int prefix) {
        static Network parse(String text) {
            int slash = text.indexOf('/');
            InetAddress address = literal(slash < 0 ? text : text.substring(0, slash));
            if (address == null) {
                throw new IllegalArgumentException("Not an IP address or network in app.security.trusted-proxies: " + text);
            }
            int bits = address.getAddress().length * 8;
            int prefix = slash < 0 ? bits : Integer.parseInt(text.substring(slash + 1));
            if (prefix < 0 || prefix > bits) {
                throw new IllegalArgumentException("Wrong network size in app.security.trusted-proxies: " + text);
            }
            return new Network(address.getAddress(), prefix);
        }

        boolean contains(InetAddress candidate) {
            byte[] other = candidate.getAddress();
            if (other.length != address.length) return false;
            int full = prefix / 8;
            for (int i = 0; i < full; i++) {
                if (other[i] != address[i]) return false;
            }
            int rest = prefix % 8;
            if (rest == 0) return true;
            int mask = (0xFF << (8 - rest)) & 0xFF;
            return (other[full] & mask) == (address[full] & mask);
        }
    }

    boolean isTrusted(String address) {
        InetAddress parsed = literal(address);
        return parsed != null && trustedProxies.stream().anyMatch(network -> network.contains(parsed));
    }

    public Bucket resolveBucket(String ip) {
        return cache.computeIfAbsent(ip, this::newBucket);
    }

    private Bucket newBucket(String ip) {
        Bandwidth limit = Bandwidth.builder()
                .capacity(5)
                .refillGreedy(5, Duration.ofMinutes(1))
                .build();

        return Bucket.builder()
                .addLimit(limit)
                .build();
    }

    public String getClientIp(HttpServletRequest request) {
        String remote = request.getRemoteAddr();
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded == null || forwarded.isBlank() || !isTrusted(remote)) {
            return remote;
        }
        String[] hops = forwarded.split(",");
        for (int i = hops.length - 1; i >= 0; i--) {
            String hop = hops[i].trim();
            if (!hop.isEmpty() && !isTrusted(hop)) {
                return hop;
            }
        }
        return remote;
    }

    public void verifyLoginLimit(String ip) {
        Bucket bucket = resolveBucket(ip);
        if (!bucket.tryConsume(1)) {
            throw new RateLimitExceededException("Login rate limit exceeded. Please try again later.");
        }
    }
}
