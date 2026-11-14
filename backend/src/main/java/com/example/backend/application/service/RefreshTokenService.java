package com.example.backend.application.service;

import com.example.backend.application.service.audit.ClientInfo;
import com.example.backend.domain.auth.RefreshToken;
import com.example.backend.domain.auth.RefreshTokenRepository;
import com.example.backend.domain.user.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Sessions behind refresh tokens. A session is created at login and keeps its ID for as long as the user stays
 * signed in on that device; its refresh token is replaced on every use. The database holds only token hashes.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RefreshTokenService {
    private static final SecureRandom RANDOM = new SecureRandom();
    /** Scripts and forgotten browsers would otherwise pile up sessions for a week each. */
    static final int MAX_SESSIONS_PER_USER = 20;

    private final RefreshTokenRepository refreshTokenRepository;
    private final UserRepository userRepository;

    @Value("${security.refresh-token.expiration:604800000}")
    private long refreshTokenDuration;

    /** A session and the token for the browser's cookie. The token is never stored, so it exists only here. */
    public record IssuedSession(RefreshToken session, String token) {
    }

    static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    public static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }

    @Transactional
    public IssuedSession createSession(UUID userId, ClientInfo client) {
        String token = newToken();
        ZonedDateTime now = ZonedDateTime.now();
        RefreshToken session = RefreshToken.builder()
                .user(userRepository.getReferenceById(userId))
                .token(hash(token))
                .expiryDate(now.plus(refreshTokenDuration, ChronoUnit.MILLIS))
                .revoked(false)
                .createdAt(now)
                .lastUsedAt(now)
                .ipAddress(client.ipAddress())
                .userAgent(client.userAgent())
                .build();
        RefreshToken saved = refreshTokenRepository.save(session);
        dropOldestSessions(userId);
        return new IssuedSession(saved, token);
    }

    /** Keeps the most recently used sessions of a user and ends the rest. */
    private void dropOldestSessions(UUID userId) {
        List<RefreshToken> sessions = refreshTokenRepository.findByUser_IdOrderByLastUsedAtDesc(userId);
        if (sessions.size() > MAX_SESSIONS_PER_USER) {
            refreshTokenRepository.deleteAll(sessions.subList(MAX_SESSIONS_PER_USER, sessions.size()));
        }
    }

    /** Checks a refresh token and replaces it with a new one in the same session. */
    @Transactional
    public IssuedSession rotate(String token, ClientInfo client) {
        RefreshToken session = refreshTokenRepository.findByToken(hash(token))
                .orElseThrow(() -> new BadCredentialsException("Invalid refresh token"));
        ZonedDateTime now = ZonedDateTime.now();
        if (session.getExpiryDate().isBefore(now)) {
            refreshTokenRepository.delete(session);
            throw new BadCredentialsException("Refresh token expired. Please log in again.");
        }
        if (session.isRevoked()) {
            throw new BadCredentialsException("Refresh token revoked. Please log in again.");
        }
        String next = newToken();
        session.setToken(hash(next));
        session.setExpiryDate(now.plus(refreshTokenDuration, ChronoUnit.MILLIS));
        session.setLastUsedAt(now);
        session.setIpAddress(client.ipAddress());
        session.setUserAgent(client.userAgent());
        return new IssuedSession(refreshTokenRepository.save(session), next);
    }

    public Optional<RefreshToken> findByToken(String token) {
        return refreshTokenRepository.findByToken(hash(token));
    }

    public boolean isActive(UUID sessionId) {
        return refreshTokenRepository.existsById(sessionId);
    }

    public List<RefreshToken> sessionsOf(UUID userId) {
        return refreshTokenRepository.findByUser_IdOrderByLastUsedAtDesc(userId);
    }

    /** Ends one session of the user. Returns false when the user has no such session. */
    @Transactional
    public boolean endSession(UUID userId, UUID sessionId) {
        return refreshTokenRepository.findByIdAndUser_Id(sessionId, userId).map(session -> {
            refreshTokenRepository.delete(session);
            return true;
        }).orElse(false);
    }

    /** Ends every session of the user except the given one, which may be null to end all of them. */
    @Transactional
    public int endOtherSessions(UUID userId, UUID keep) {
        return refreshTokenRepository.deleteOtherSessions(userId, keep == null ? new UUID(0, 0) : keep);
    }

    @Transactional
    public void deleteRefreshToken(String token) {
        refreshTokenRepository.findByToken(hash(token)).ifPresent(refreshTokenRepository::delete);
    }

    @Scheduled(cron = "0 0 0 * * ?")
    @Transactional
    public void purgeExpiredTokens() {
        int deletedCount = refreshTokenRepository.deleteAllExpiredSince(ZonedDateTime.now());
        log.info("Deleted {} expired refresh tokens.", deletedCount);
    }
}
