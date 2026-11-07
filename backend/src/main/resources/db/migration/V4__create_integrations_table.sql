CREATE TABLE integrations
(
    id               UUID PRIMARY KEY,
    name             VARCHAR(50)  NOT NULL,
    type             VARCHAR(50)  NOT NULL,
    url              VARCHAR(255) NOT NULL,
    auth_type        VARCHAR(50)  NOT NULL    DEFAULT 'NONE',
    auth_credentials VARCHAR(2048),
    settings         JSONB,
    is_active        BOOLEAN                  DEFAULT TRUE,
    created_at       TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE dashboard_widgets
(
    id             UUID PRIMARY KEY,
    user_id        UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    integration_id UUID REFERENCES integrations (id) ON DELETE CASCADE,
    type           VARCHAR(50) NOT NULL,
    position_x     INT         NOT NULL     DEFAULT 0,
    position_y     INT         NOT NULL     DEFAULT 0,
    width          INT         NOT NULL     DEFAULT 1,
    height         INT         NOT NULL     DEFAULT 1,
    settings       JSONB,
    created_at     TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at     TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_dashboard_widgets_user_id ON dashboard_widgets (user_id);
CREATE INDEX idx_dashboard_widgets_integration_id ON dashboard_widgets (integration_id);