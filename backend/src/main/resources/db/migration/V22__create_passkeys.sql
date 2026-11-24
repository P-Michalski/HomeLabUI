-- Passkeys (WebAuthn credentials). Only the public key and its metadata are stored; the private key never leaves
-- the user's device or password manager.
CREATE TABLE passkeys
(
    id                       UUID PRIMARY KEY,
    user_id                  UUID                     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    credential_id            VARCHAR(1400)            NOT NULL UNIQUE,
    attested_credential_data BYTEA                    NOT NULL,
    sign_count               BIGINT                   NOT NULL DEFAULT 0,
    transports               VARCHAR(200),
    uv_initialized           BOOLEAN                  NOT NULL DEFAULT TRUE,
    backup_eligible          BOOLEAN,
    backup_state             BOOLEAN,
    name                     VARCHAR(60)              NOT NULL,
    created_at               TIMESTAMP WITH TIME ZONE NOT NULL,
    last_used_at             TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_passkeys_user ON passkeys (user_id);

-- An administrator can require two-step login (an authenticator app or a passkey) of an account.
ALTER TABLE users ADD COLUMN two_step_required BOOLEAN NOT NULL DEFAULT FALSE;
