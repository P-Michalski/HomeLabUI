CREATE TABLE password_reset_tokens
(
    id          UUID PRIMARY KEY,
    token       VARCHAR(255)             NOT NULL UNIQUE,
    expiry_date TIMESTAMP WITH TIME ZONE NOT NULL,

    user_id     UUID                     NOT NULL,
    CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);