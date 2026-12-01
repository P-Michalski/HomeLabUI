-- Host agents: a small program on a machine that reports its state and runs the actions the machine allows.
-- Each agent belongs to an integration of type AGENT, so its widgets, problems and permissions work like any other.
CREATE TABLE agents
(
    id                    UUID PRIMARY KEY,
    integration_id        UUID                     NOT NULL UNIQUE REFERENCES integrations (id) ON DELETE CASCADE,
    -- SHA-256 of the one-time code the installer uses; cleared once the agent enrolled.
    enrollment_code_hash  VARCHAR(64) UNIQUE,
    enrollment_expires_at TIMESTAMP WITH TIME ZONE,
    -- SHA-256 of the agent's token; the token itself is only on the host.
    token_hash            VARCHAR(64) UNIQUE,
    hostname              VARCHAR(255),
    os                    VARCHAR(255),
    arch                  VARCHAR(20),
    version               VARCHAR(40),
    -- Actions the host allows, as the agent reported them ("service:nginx", "container:*", "reboot").
    allowed               JSONB,
    -- The latest report, as the agent sent it.
    report                JSONB,
    last_seen_at          TIMESTAMP WITH TIME ZONE,
    last_address          VARCHAR(64),
    enrolled_at           TIMESTAMP WITH TIME ZONE,
    created_at            TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE TABLE agent_commands
(
    id           UUID PRIMARY KEY,
    agent_id     UUID                     NOT NULL REFERENCES agents (id) ON DELETE CASCADE,
    action       VARCHAR(40)              NOT NULL,
    target       VARCHAR(200),
    -- PENDING, SENT, DONE, FAILED or EXPIRED.
    status       VARCHAR(10)              NOT NULL,
    output       TEXT,
    requested_by VARCHAR(100),
    created_at   TIMESTAMP WITH TIME ZONE NOT NULL,
    finished_at  TIMESTAMP WITH TIME ZONE
);

CREATE INDEX agent_commands_agent_status ON agent_commands (agent_id, status);
