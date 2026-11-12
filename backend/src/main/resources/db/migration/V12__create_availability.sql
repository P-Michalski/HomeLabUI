-- Whether each integration answered, counted per hour from the background checks: enough for uptime
-- percentages and response times over months, at 24 rows per integration and day.
CREATE TABLE availability_hourly
(
    integration_id    UUID                     NOT NULL REFERENCES integrations (id) ON DELETE CASCADE,
    hour              TIMESTAMP WITH TIME ZONE NOT NULL,
    checks            INTEGER                  NOT NULL,
    failures          INTEGER                  NOT NULL,
    total_response_ms BIGINT                   NOT NULL,
    last_reason       VARCHAR(32),
    PRIMARY KEY (integration_id, hour)
);
CREATE INDEX idx_availability_hour ON availability_hourly (hour);
