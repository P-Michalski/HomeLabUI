-- Widget Studio designs kept apart from any dashboard: drafts a user works on, and designs shared with everyone on
-- this HomeLabUI. The design is the widget's settings as the studio writes them; its size is in dashboard tiles.
CREATE TABLE widget_designs
(
    id          UUID PRIMARY KEY,
    owner_id    UUID                     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name        VARCHAR(80)              NOT NULL,
    description VARCHAR(300),
    shared      BOOLEAN                  NOT NULL DEFAULT FALSE,
    width       INTEGER                  NOT NULL DEFAULT 4,
    height      INTEGER                  NOT NULL DEFAULT 4,
    settings    JSONB                    NOT NULL,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_widget_designs_owner ON widget_designs (owner_id);
CREATE INDEX idx_widget_designs_shared ON widget_designs (shared) WHERE shared;
