package com.example.backend.application.service;

import com.example.backend.domain.auth.RefreshToken;
import com.example.backend.domain.auth.RefreshTokenRepository;
import com.example.backend.domain.user.User;
import com.example.backend.domain.user.UserRepository;
import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.ZonedDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class RefreshTokenService {
    private final RefreshTokenRepository refreshTokenRepository;
    private final UserRepository userRepository;

    @Value("${security.refresh-token.expiration:604800000}")
    private long refreshTokenDuration;

    @Transactional
    public RefreshToken createRefreshToken(UUID userId) {
        User user = userRepository.getReferenceById(userId);

        RefreshToken refreshToken = RefreshToken.builder()
                .user(user)
                .token(UUID.randomUUID().toString())
                .expiryDate(ZonedDateTime.now().plus(refreshTokenDuration, ChronoUnit.MILLIS))
                .revoked(false)
                .build();

        return refreshTokenRepository.save(refreshToken);
    }

    public Optional<RefreshToken> getByToken(String token) {
        return refreshTokenRepository.findByToken(token);
    }

    @Transactional
    public RefreshToken verifyExpiration(RefreshToken token) {
        if (token.getExpiryDate().isBefore(ZonedDateTime.now())) {
            refreshTokenRepository.delete(token);
            throw new RuntimeException("Refresh token expired. Please login again.");
        }
        if (token.isRevoked()) {
            throw new RuntimeException("Refresh token revoked. Please login again.");
        }
        return token;
    }

    @Transactional
    public void deleteRefreshToken(String token) {
        refreshTokenRepository.findByToken(token)
                .ifPresent(refreshTokenRepository::delete);
    }

    @Scheduled(cron = "0 0 0 * * ?")
    @Transactional
    public void purgeExpiredTokens() {
        ZonedDateTime now = ZonedDateTime.now();
        int deletedCount = refreshTokenRepository.deleteAllExpiredSince(now);
        System.out.println("Deleted " + deletedCount + " expired refresh tokens.");
    }
}
