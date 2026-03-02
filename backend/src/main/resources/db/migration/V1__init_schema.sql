CREATE TABLE users
(
    id          UUID PRIMARY KEY,

    -- login credentials
    username    VARCHAR(50)  NOT NULL UNIQUE,
    email       VARCHAR(100) NOT NULL UNIQUE,
    password    VARCHAR(255),                             -- password hash

    -- user role and provider
    role        VARCHAR(20)  NOT NULL    DEFAULT 'USER',  -- 'USER', 'ADMIN'
    provider    VARCHAR(20)  NOT NULL    DEFAULT 'LOCAL', -- 'LOCAL', 'GOOGLE', 'GITHUB'

    -- account status
    enabled     BOOLEAN      NOT NULL    DEFAULT TRUE,
    locked      BOOLEAN      NOT NULL    DEFAULT FALSE,

    -- MFA (TOTP)
    mfa_enabled BOOLEAN      NOT NULL    DEFAULT FALSE,
    mfa_secret  VARCHAR(255),

    -- profile
    avatar_url  VARCHAR(255),
    first_name  VARCHAR(50),
    last_name   VARCHAR(50),
    locale      VARCHAR(5),
    description TEXT,

    -- timestamps
    created_at  TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP WITH TIME ZONE,
    last_login  TIMESTAMP WITH TIME ZONE
);