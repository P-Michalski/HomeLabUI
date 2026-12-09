package com.example.backend.domain.user;

import jakarta.persistence.*;
import lombok.*;

import java.time.ZonedDateTime;
import java.util.UUID;

/** A picture a user uploaded for their account: a square PNG, JPEG or WebP image, cropped in the browser. */
@Entity
@Table(name = "user_avatars")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserAvatar {
    @Id
    @Column(name = "user_id")
    private UUID userId;

    @Column(name = "content_type", nullable = false, length = 20)
    private String contentType;

    @Column(nullable = false)
    private byte[] data;

    @Column(name = "updated_at", nullable = false)
    private ZonedDateTime updatedAt;
}
