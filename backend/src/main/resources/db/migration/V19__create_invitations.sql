-- Invitations: the only way to make an account apart from an administrator creating it. Only a hash of the token is
-- kept, so the links cannot be read back from the database.
CREATE TABLE invitations
(
    id         UUID PRIMARY KEY,
    token_hash VARCHAR(64)              NOT NULL UNIQUE,
    email      VARCHAR(100),
    role       VARCHAR(20)              NOT NULL,
    created_by UUID                     REFERENCES users (id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    used_at    TIMESTAMP WITH TIME ZONE,
    used_by    UUID                     REFERENCES users (id) ON DELETE SET NULL,
    revoked_at TIMESTAMP WITH TIME ZONE
);
