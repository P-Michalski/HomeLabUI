package com.example.backend.application.dto.auth;

import com.example.backend.domain.auth.RefreshToken;

import java.time.ZonedDateTime;
import java.util.UUID;

/** A signed-in device, as the account's security page lists it. */
public record SessionResponse(UUID id, ZonedDateTime createdAt, ZonedDateTime lastUsedAt, String ipAddress, String userAgent,
                              boolean current) {
    public static SessionResponse from(RefreshToken session, UUID currentSessionId) {
        return new SessionResponse(session.getId(), session.getCreatedAt(), session.getLastUsedAt(), session.getIpAddress(),
                session.getUserAgent(), session.getId().equals(currentSessionId));
    }
}
