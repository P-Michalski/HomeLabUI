-- Automations: "when this happens, do that". The trigger and the actions are JSON, checked by the application.
CREATE TABLE automations
(
    id               UUID PRIMARY KEY,
    owner_id         UUID                     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name             VARCHAR(100)             NOT NULL,
    enabled          BOOLEAN                  NOT NULL DEFAULT TRUE,
    trigger_type     VARCHAR(30)              NOT NULL,
    trigger_config   JSONB                    NOT NULL,
    actions          JSONB                    NOT NULL,
    cooldown_minutes INT                      NOT NULL DEFAULT 10,
    last_run_at      TIMESTAMP WITH TIME ZONE,
    created_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
CREATE INDEX idx_automations_owner ON automations (owner_id);

-- What each automation did, newest first on the page; old runs are trimmed per automation.
CREATE TABLE automation_runs
(
    id            UUID PRIMARY KEY,
    automation_id UUID                     NOT NULL REFERENCES automations (id) ON DELETE CASCADE,
    started_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    reason        VARCHAR(300)             NOT NULL,
    success       BOOLEAN                  NOT NULL,
    details       VARCHAR(2000)
);
CREATE INDEX idx_automation_runs_automation ON automation_runs (automation_id, started_at DESC);
