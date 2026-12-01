-- Sign-in with GitHub and Google was removed. Accounts made that way become local accounts; those without a
-- password get one through a link an administrator generates on the Users page.
UPDATE users SET provider = 'LOCAL' WHERE provider <> 'LOCAL';

-- The built-in administrator account starts with well-known credentials; it must replace its login, e-mail and
-- password at the first sign-in before it can do anything else.
ALTER TABLE users ADD COLUMN credentials_change_required BOOLEAN NOT NULL DEFAULT FALSE;

-- Outgoing e-mail (SMTP), set by an administrator in the app instead of environment variables. One row at most.
CREATE TABLE mail_settings
(
    id         SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    enabled    BOOLEAN      NOT NULL DEFAULT FALSE,
    host       VARCHAR(255),
    port       INTEGER      NOT NULL DEFAULT 587,
    security   VARCHAR(20)  NOT NULL DEFAULT 'STARTTLS', -- NONE, STARTTLS or SSL
    username   VARCHAR(255),
    password   TEXT,                                     -- encrypted with ENCRYPTION_KEY
    from_address VARCHAR(255),
    from_name  VARCHAR(100),
    updated_at TIMESTAMP WITH TIME ZONE,
    updated_by VARCHAR(100)
);
