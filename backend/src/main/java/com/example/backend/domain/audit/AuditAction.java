package com.example.backend.domain.audit;

/** Everything the audit log records. Each action belongs to one category. */
public enum AuditAction {
    LOGIN(AuditCategory.AUTH),
    LOGIN_FAILED(AuditCategory.AUTH),
    LOGIN_MFA_FAILED(AuditCategory.AUTH),
    LOGIN_BACKUP_CODE(AuditCategory.AUTH),
    LOGIN_PASSKEY(AuditCategory.AUTH),
    /** Kept for entries written before sign-in with GitHub and Google was removed. */
    OAUTH_LOGIN(AuditCategory.AUTH),
    ACCOUNT_CREATED(AuditCategory.AUTH),
    LOGOUT(AuditCategory.AUTH),

    PASSWORD_CHANGED(AuditCategory.ACCOUNT),
    PASSWORD_RESET(AuditCategory.ACCOUNT),
    INITIAL_CREDENTIALS_REPLACED(AuditCategory.ACCOUNT),
    MFA_ENABLED(AuditCategory.ACCOUNT),
    MFA_DISABLED(AuditCategory.ACCOUNT),
    BACKUP_CODES_CREATED(AuditCategory.ACCOUNT),
    PASSKEY_ADDED(AuditCategory.ACCOUNT),
    PASSKEY_REMOVED(AuditCategory.ACCOUNT),
    SESSION_ENDED(AuditCategory.ACCOUNT),
    OTHER_SESSIONS_ENDED(AuditCategory.ACCOUNT),

    USER_UPDATED(AuditCategory.ADMIN),
    PASSWORD_RESET_LINK_CREATED(AuditCategory.ADMIN),
    USER_CREATED(AuditCategory.ADMIN),
    USER_DELETED(AuditCategory.ADMIN),
    PERMISSIONS_CHANGED(AuditCategory.ADMIN),
    TWO_STEP_RESET(AuditCategory.ADMIN),
    INVITATION_CREATED(AuditCategory.ADMIN),
    INVITATION_REVOKED(AuditCategory.ADMIN),

    INTEGRATION_CREATED(AuditCategory.INTEGRATION),
    INTEGRATION_UPDATED(AuditCategory.INTEGRATION),
    INTEGRATION_DELETED(AuditCategory.INTEGRATION),
    SECRET_ROTATED(AuditCategory.INTEGRATION),
    PLUGIN_SAVED(AuditCategory.INTEGRATION),
    PLUGIN_DELETED(AuditCategory.INTEGRATION),
    AGENT_CREATED(AuditCategory.INTEGRATION),
    AGENT_ENROLLED(AuditCategory.INTEGRATION),
    AGENT_REMOVED(AuditCategory.INTEGRATION),
    AGENT_COMMAND(AuditCategory.INTEGRATION),
    SECRET_POLICY_CHANGED(AuditCategory.INTEGRATION),
    SECRETS_REENCRYPTED(AuditCategory.ADMIN),
    MAIL_SETTINGS_CHANGED(AuditCategory.ADMIN),
    BACKUP_EXPORTED(AuditCategory.ADMIN),
    BACKUP_RESTORED(AuditCategory.ADMIN),
    NETWORK_SCANNED(AuditCategory.INTEGRATION),

    WIDGET_ACTION(AuditCategory.ACTION),
    UPDATE_INSTALLED(AuditCategory.ACTION),
    AUTOMATION_SAVED(AuditCategory.ACTION),
    AUTOMATION_DELETED(AuditCategory.ACTION),
    AUTOMATION_RUN(AuditCategory.ACTION),

    BOARD_COPIED_TO_USER(AuditCategory.DASHBOARD),
    BOARD_IMPORTED(AuditCategory.DASHBOARD);

    private final AuditCategory category;

    AuditAction(AuditCategory category) {
        this.category = category;
    }

    public AuditCategory category() {
        return category;
    }
}
