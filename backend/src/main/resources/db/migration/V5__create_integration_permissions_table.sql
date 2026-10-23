CREATE TABLE integration_permissions
(
    id             UUID PRIMARY KEY,
    user_id        UUID    NOT NULL,
    integration_id UUID    NOT NULL,
    can_read       BOOLEAN NOT NULL DEFAULT TRUE,
    can_execute    BOOLEAN NOT NULL DEFAULT FALSE,

    CONSTRAINT uk_user_integration UNIQUE (user_id, integration_id),

    CONSTRAINT fk_permission_user
        FOREIGN KEY (user_id)
            REFERENCES users (id)
            ON DELETE CASCADE,

    CONSTRAINT fk_permission_integration
        FOREIGN KEY (integration_id)
            REFERENCES integrations (id)
            ON DELETE CASCADE
);