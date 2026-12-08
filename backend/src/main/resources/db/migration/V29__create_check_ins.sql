-- Daily check-ins of the check-in widget: one row per user and day they checked in, in the user's own calendar.
CREATE TABLE check_in_days
(
    user_id    UUID                     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    day        DATE                     NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, day)
);

-- The dog of the check-in widget (breed, coat, look, toy), kept as the frontend sends it.
CREATE TABLE check_in_companions
(
    user_id    UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    config     JSONB                    NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);
