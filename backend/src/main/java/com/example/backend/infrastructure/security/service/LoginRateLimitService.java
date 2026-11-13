package com.example.backend.infrastructure.security.service;

import com.example.backend.infrastructure.exception.RateLimitExceededException;
import io.github.bucket4j.Bandwidth;
import io.github.bucket4j.Bucket;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.Arrays;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;

/**
 * Allows five login attempts per minute from one address.
 *
 * Behind a reverse proxy every request comes from the proxy, so the client's address is taken from
 * X-Forwarded-For, but only when the request really comes from a trusted proxy (app.security.trusted-proxies,
 * loopback by default). The header is then read from the right, because a client can put anything at its
 * start; the first address that is not a trusted proxy is the client. Without that, an attacker could send a
 * different made-up address with every attempt and never run out of tries.
 */
@Service
public class LoginRateLimitService {
    private final Map<String, Bucket> cache = new ConcurrentHashMap<>();
    private final Set<String> trustedProxies;

    public LoginRateLimitService(@Value("${app.security.trusted-proxies:127.0.0.1,::1}") String trustedProxies) {
        this.trustedProxies = Arrays.stream(trustedProxies.split(","))
                .map(String::trim)
                .filter(address -> !address.isEmpty())
                .collect(Collectors.toUnmodifiableSet());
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
        if (forwarded == null || forwarded.isBlank() || !trustedProxies.contains(remote)) {
            return remote;
        }
        String[] hops = forwarded.split(",");
        for (int i = hops.length - 1; i >= 0; i--) {
            String hop = hops[i].trim();
            if (!hop.isEmpty() && !trustedProxies.contains(hop)) {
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
