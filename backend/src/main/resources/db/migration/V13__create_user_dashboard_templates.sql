-- Dashboards users saved as templates, for themselves or (shared) for everyone on this HomeLabUI.
CREATE TABLE user_dashboard_templates
(
    id          UUID PRIMARY KEY,
    owner_id    UUID                     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name        VARCHAR(60)              NOT NULL,
    description VARCHAR(300),
    shared      BOOLEAN                  NOT NULL DEFAULT FALSE,
    -- The widgets as exported (JSON list of WidgetExportDto).
    widgets     TEXT                     NOT NULL,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
CREATE INDEX idx_user_dashboard_templates_owner ON user_dashboard_templates (owner_id);
