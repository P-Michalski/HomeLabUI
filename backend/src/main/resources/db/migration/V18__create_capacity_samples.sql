-- How full each storage was over time (Proxmox storage, TrueNAS pools, PBS datastores, ...), recorded every half hour,
-- so the capacity page can tell when it will be full.
CREATE TABLE capacity_samples
(
    id             BIGSERIAL PRIMARY KEY,
    integration_id UUID                     NOT NULL REFERENCES integrations (id) ON DELETE CASCADE,
    resource       VARCHAR(200)             NOT NULL,
    used           DOUBLE PRECISION         NOT NULL,
    total          DOUBLE PRECISION         NOT NULL,
    recorded_at    TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_capacity_samples_lookup ON capacity_samples (integration_id, resource, recorded_at);
CREATE INDEX idx_capacity_samples_recorded_at ON capacity_samples (recorded_at);
