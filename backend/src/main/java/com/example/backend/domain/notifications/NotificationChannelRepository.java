package com.example.backend.domain.notifications;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface NotificationChannelRepository extends JpaRepository<NotificationChannel, UUID> {
    List<NotificationChannel> findByUserIdOrderByCreatedAt(UUID userId);

    List<NotificationChannel> findByUserIdAndEnabledTrue(UUID userId);

    Optional<NotificationChannel> findByIdAndUserId(UUID id, UUID userId);
}
