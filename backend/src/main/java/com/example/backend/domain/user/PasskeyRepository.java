package com.example.backend.domain.user;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface PasskeyRepository extends JpaRepository<Passkey, UUID> {
    Optional<Passkey> findByCredentialId(String credentialId);

    List<Passkey> findByUserIdOrderByCreatedAtAsc(UUID userId);

    Optional<Passkey> findByIdAndUserId(UUID id, UUID userId);

    long countByUserId(UUID userId);

    boolean existsByUserId(UUID userId);

    @Modifying
    @Query("delete from Passkey p where p.user.id = :userId")
    int deleteByUserId(@Param("userId") UUID userId);
}
