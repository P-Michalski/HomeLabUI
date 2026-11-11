-- Problems reported by integrations (alerts, failed checks, unreachable services), per user, with their
-- whole life: first seen, last seen, accepted, and when they stopped. Open rows have resolved_at NULL.
CREATE TABLE problems
(
    id               BIGSERIAL PRIMARY KEY,
    user_id          UUID                     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    fingerprint      VARCHAR(600)             NOT NULL,
    integration_id   UUID,
    integration_name VARCHAR(100)             NOT NULL,
    source           VARCHAR(64)              NOT NULL,
    severity         VARCHAR(16)              NOT NULL,
    title            VARCHAR(500)             NOT NULL,
    detail           VARCHAR(1000),
    first_seen       TIMESTAMP WITH TIME ZONE NOT NULL,
    last_seen        TIMESTAMP WITH TIME ZONE NOT NULL,
    acknowledged_at  TIMESTAMP WITH TIME ZONE,
    resolved_at      TIMESTAMP WITH TIME ZONE
);

-- One open row per problem; once resolved, the same problem may open again as a new row.
CREATE UNIQUE INDEX uq_problems_open ON problems (user_id, fingerprint) WHERE resolved_at IS NULL;
CREATE INDEX idx_problems_history ON problems (user_id, resolved_at);
