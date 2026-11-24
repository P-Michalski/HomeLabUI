package com.example.backend.domain.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.ZonedDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface InvitationRepository extends JpaRepository<Invitation, UUID> {
    Optional<Invitation> findByTokenHash(String tokenHash);

    List<Invitation> findAllByOrderByCreatedAtDesc();

    /** Marks a pending invitation used; 0 when someone else used, revoked or outlived it first. */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("update Invitation i set i.usedAt = :now, i.usedBy = :user where i.id = :id and i.usedAt is null "
            + "and i.revokedAt is null and i.expiresAt > :now")
    int markUsed(@Param("id") UUID id, @Param("user") User user, @Param("now") ZonedDateTime now);
}
