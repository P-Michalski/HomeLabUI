package com.example.backend.domain.checkin;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.io.Serializable;
import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.UUID;

/** One day on which a user checked in. */
@Entity
@Table(name = "check_in_days")
@IdClass(CheckInDay.Key.class)
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class CheckInDay {
    @Id
    @Column(name = "user_id")
    private UUID userId;

    /** The day in the user's own calendar. */
    @Id
    @Column(name = "day")
    private LocalDate date;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false, nullable = false)
    private ZonedDateTime createdAt;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @EqualsAndHashCode
    public static class Key implements Serializable {
        private UUID userId;
        private LocalDate date;
    }
}
