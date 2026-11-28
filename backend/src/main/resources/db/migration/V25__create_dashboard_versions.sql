-- Earlier states of each dashboard, saved before it changes (at most one per editing session), to undo changes.
CREATE TABLE dashboard_versions
(
    id           UUID PRIMARY KEY,
    dashboard_id UUID                     NOT NULL REFERENCES dashboards (id) ON DELETE CASCADE,
    user_id      UUID                     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name         VARCHAR(100)             NOT NULL,
    icon         VARCHAR(60),
    reason       VARCHAR(20)              NOT NULL,
    widgets      TEXT                     NOT NULL,
    widget_count INTEGER                  NOT NULL,
    created_at   TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_dashboard_versions_board ON dashboard_versions (dashboard_id, created_at DESC);
