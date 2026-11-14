package com.example.backend.domain.audit;

/** Groups audit events for filtering: signing in, the user's own account, administration, and changes to the homelab. */
public enum AuditCategory {
    AUTH,
    ACCOUNT,
    ADMIN,
    INTEGRATION,
    ACTION,
    DASHBOARD
}
