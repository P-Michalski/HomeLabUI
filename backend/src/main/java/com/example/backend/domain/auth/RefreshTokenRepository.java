package com.example.backend.domain.auth;

import com.example.backend.domain.user.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface RefreshTokenRepository extends JpaRepository<RefreshToken, UUID> {
    Optional<RefreshToken> findByToken(String token);

    List<RefreshToken> findByUser_IdOrderByLastUsedAtDesc(UUID userId);

    Optional<RefreshToken> findByIdAndUser_Id(UUID id, UUID userId);

    void deleteByUser(User user);

    @Modifying
    @Query("DELETE FROM RefreshToken rt WHERE rt.user.id = :userId AND rt.id <> :keep")
    int deleteOtherSessions(UUID userId, UUID keep);

    @Modifying
    @Query("DELETE FROM RefreshToken rt where rt.expiryDate < :now")
    int deleteAllExpiredSince(ZonedDateTime now);
}
