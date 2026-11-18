package com.example.backend.domain.notifications;

import jakarta.persistence.*;
import lombok.*;

import java.util.UUID;

/** When a user is told about problems. Users without a row get the defaults. */
@Entity
@Table(name = "notification_settings")
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class NotificationSettings {
    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Builder.Default
    @Column(name = "min_severity", nullable = false, length = 16)
    private String minSeverity = "bad";

    @Builder.Default
    @Column(name = "delay_minutes", nullable = false)
    private int delayMinutes = 2;

    @Builder.Default
    @Column(name = "notify_resolved", nullable = false)
    private boolean notifyResolved = true;

    /** A language of the app (en, pl, de, fr, es, it, pt); null writes in the language of the user's account. */
    @Column(length = 8)
    private String language;

    public static NotificationSettings defaults(UUID userId) {
        return NotificationSettings.builder().userId(userId).build();
    }
}
