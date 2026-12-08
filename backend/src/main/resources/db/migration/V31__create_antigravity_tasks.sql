-- Tasks given to Google Antigravity agents. The Gemini API has no call that lists interactions, so the app keeps
-- the ones it started, with what the agent reported last.
CREATE TABLE antigravity_tasks
(
    id               UUID PRIMARY KEY,
    integration_id   UUID                     NOT NULL REFERENCES integrations (id) ON DELETE CASCADE,
    title            VARCHAR(200)             NOT NULL,
    prompt           TEXT                     NOT NULL,
    instructions     TEXT                     NOT NULL,
    location         VARCHAR(10)              NOT NULL,
    repository       VARCHAR(300),
    branch           VARCHAR(200),
    local_project    VARCHAR(200),
    environment_id   VARCHAR(200),
    agent            VARCHAR(100)             NOT NULL,
    model            VARCHAR(100),
    interaction_id   VARCHAR(200)             NOT NULL,
    status           VARCHAR(40)              NOT NULL,
    review           VARCHAR(20)              NOT NULL DEFAULT 'PENDING',
    output           TEXT,
    activity         JSONB,
    files            JSONB,
    pull_request_url VARCHAR(500),
    error            VARCHAR(1000),
    turns            INTEGER                  NOT NULL DEFAULT 1,
    total_tokens     BIGINT,
    tokens_before    BIGINT                   NOT NULL DEFAULT 0,
    created_by       VARCHAR(100),
    created_at       TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at       TIMESTAMP WITH TIME ZONE NOT NULL,
    finished_at      TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_antigravity_tasks_integration ON antigravity_tasks (integration_id, created_at DESC);
