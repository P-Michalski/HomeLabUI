package com.example.backend.application.dto.audit;

import java.util.List;

/** One page of the audit log, newest first. */
public record AuditPageResponse(List<AuditEventResponse> items, long total, int page, int size) {
}
