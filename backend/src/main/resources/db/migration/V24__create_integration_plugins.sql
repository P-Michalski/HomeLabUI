-- Integrations written as declarative plugins (JSON) and uploaded by an administrator. Built-in plugins ship with
-- the app and are not stored here.
CREATE TABLE integration_plugins
(
    id         VARCHAR(40) PRIMARY KEY,
    definition TEXT                     NOT NULL,
    created_by UUID                     REFERENCES users (id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);
