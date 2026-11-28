package com.example.backend.application.dto.audit;

import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.audit.AuditCategory;
import com.example.backend.domain.audit.AuditEvent;

import java.time.Instant;
import java.util.UUID;

public record AuditEventResponse(UUID id, Instant createdAt, UUID userId, String username, AuditCategory category, AuditAction action,
                                 boolean success, String target, String details, String ipAddress, String userAgent) {
    public static AuditEventResponse from(AuditEvent event) {
        return new AuditEventResponse(event.getId(), event.getCreatedAt(), event.getUserId(), event.getUsername(), event.getCategory(),
                event.getAction(), event.isSuccess(), event.getTarget(), event.getDetails(), event.getIpAddress(), event.getUserAgent());
    }
}
