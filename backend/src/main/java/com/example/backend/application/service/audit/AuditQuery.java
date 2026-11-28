package com.example.backend.application.service.audit;

import com.example.backend.domain.audit.AuditAction;
import com.example.backend.domain.audit.AuditCategory;
import com.example.backend.domain.audit.AuditEvent;
import org.springframework.data.jpa.domain.Specification;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Filters of the audit log page. Every field is optional. */
public record AuditQuery(String user, AuditCategory category, AuditAction action, Boolean success, Instant from, Instant to) {
    Specification<AuditEvent> toSpecification() {
        return (root, query, builder) -> {
            List<jakarta.persistence.criteria.Predicate> predicates = new ArrayList<>();
            if (user != null && !user.isBlank()) {
                predicates.add(builder.like(builder.lower(root.get("username")), "%" + escape(user.trim().toLowerCase(Locale.ROOT)) + "%", '\\'));
            }
            if (category != null) predicates.add(builder.equal(root.get("category"), category));
            if (action != null) predicates.add(builder.equal(root.get("action"), action));
            if (success != null) predicates.add(builder.equal(root.get("success"), success));
            if (from != null) predicates.add(builder.greaterThanOrEqualTo(root.get("createdAt"), from));
            if (to != null) predicates.add(builder.lessThan(root.get("createdAt"), to));
            return builder.and(predicates.toArray(jakarta.persistence.criteria.Predicate[]::new));
        };
    }

    /** % and _ in a typed-in name are literal characters, not wildcards. */
    private static String escape(String text) {
        return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
