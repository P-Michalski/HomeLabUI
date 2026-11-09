CREATE TABLE dashboards
(
    id         UUID PRIMARY KEY,
    user_id    UUID        NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name       VARCHAR(60) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_dashboards_user_id ON dashboards (user_id);

ALTER TABLE dashboard_widgets
    ADD COLUMN dashboard_id UUID REFERENCES dashboards (id) ON DELETE CASCADE;

-- Existing widgets become each user's first dashboard.
INSERT INTO dashboards (id, user_id, name)
SELECT gen_random_uuid(), user_id, 'My Dashboard'
FROM dashboard_widgets
GROUP BY user_id;

UPDATE dashboard_widgets widget
SET dashboard_id = dashboard.id
FROM dashboards dashboard
WHERE dashboard.user_id = widget.user_id;

ALTER TABLE dashboard_widgets
    ALTER COLUMN dashboard_id SET NOT NULL;

CREATE INDEX idx_dashboard_widgets_dashboard_id ON dashboard_widgets (dashboard_id);
