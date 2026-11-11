-- Numbers recorded from integrations every few minutes, for the history chart widgets.
CREATE TABLE metric_samples
(
    id             BIGSERIAL PRIMARY KEY,
    integration_id UUID                     NOT NULL REFERENCES integrations (id) ON DELETE CASCADE,
    metric         VARCHAR(64)              NOT NULL,
    value          DOUBLE PRECISION         NOT NULL,
    recorded_at    TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX idx_metric_samples_lookup ON metric_samples (integration_id, metric, recorded_at);
CREATE INDEX idx_metric_samples_recorded_at ON metric_samples (recorded_at);
