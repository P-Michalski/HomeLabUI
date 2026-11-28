-- Sessions: every refresh token is one signed-in device. It remembers when and from where it was used,
-- and the token itself is stored only as a SHA-256 hash, so a copy of the database cannot be used to sign in.
ALTER TABLE refresh_tokens ADD COLUMN created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();
ALTER TABLE refresh_tokens ADD COLUMN last_used_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now();
ALTER TABLE refresh_tokens ADD COLUMN user_agent VARCHAR(300);
ALTER TABLE refresh_tokens ADD COLUMN ip_address VARCHAR(64);
UPDATE refresh_tokens SET token = encode(sha256(convert_to(token, 'UTF8')), 'hex');
CREATE INDEX idx_refresh_tokens_user ON refresh_tokens (user_id);

-- Two-step login: the last accepted TOTP time step, so a code cannot be used twice,
-- and one-time backup codes for when the phone is lost. Backup codes are stored as BCrypt hashes.
ALTER TABLE users ADD COLUMN mfa_last_step BIGINT;

CREATE TABLE mfa_backup_codes
(
    id        UUID PRIMARY KEY,
    user_id   UUID         NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    code_hash VARCHAR(100) NOT NULL,
    used_at   TIMESTAMP WITH TIME ZONE
);
CREATE INDEX idx_mfa_backup_codes_user ON mfa_backup_codes (user_id);

-- Audit log: who did what and when. The username is copied, so entries stay readable after a user is deleted.
CREATE TABLE audit_events
(
    id         UUID PRIMARY KEY,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    user_id    UUID REFERENCES users (id) ON DELETE SET NULL,
    username   VARCHAR(100),
    category   VARCHAR(20)              NOT NULL,
    action     VARCHAR(60)              NOT NULL,
    success    BOOLEAN                  NOT NULL,
    target     VARCHAR(200),
    details    VARCHAR(1000),
    ip_address VARCHAR(64),
    user_agent VARCHAR(300)
);
CREATE INDEX idx_audit_events_created ON audit_events (created_at DESC);
CREATE INDEX idx_audit_events_user ON audit_events (user_id, created_at DESC);
