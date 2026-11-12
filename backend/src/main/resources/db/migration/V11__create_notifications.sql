-- Where a user wants to hear about problems (ntfy, Gotify, Discord, Telegram, a webhook or e-mail), and when.
CREATE TABLE notification_channels
(
    id         UUID PRIMARY KEY,
    user_id    UUID                     NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    name       VARCHAR(100)             NOT NULL,
    type       VARCHAR(20)              NOT NULL,
    -- The address that is not secret: a topic or server URL, a chat ID, an e-mail address.
    target     VARCHAR(500),
    -- Tokens and webhook URLs, encrypted; never sent back to the browser.
    secret     TEXT,
    enabled    BOOLEAN                  NOT NULL DEFAULT TRUE,
    last_sent  TIMESTAMP WITH TIME ZONE,
    last_error VARCHAR(500),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
CREATE INDEX idx_notification_channels_user ON notification_channels (user_id);

CREATE TABLE notification_settings
(
    user_id         UUID PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    -- "bad" sends only errors, "warning" sends warnings too.
    min_severity    VARCHAR(16) NOT NULL DEFAULT 'bad',
    -- A problem must last this long before anyone is told, so short blips stay quiet.
    delay_minutes   INTEGER     NOT NULL DEFAULT 2,
    notify_resolved BOOLEAN     NOT NULL DEFAULT TRUE
);

-- When a problem was considered for a notification, and when its end was announced.
ALTER TABLE problems ADD COLUMN notified_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE problems ADD COLUMN resolved_notified_at TIMESTAMP WITH TIME ZONE;
-- Problems that already existed are not announced after the upgrade.
UPDATE problems SET notified_at = now(), resolved_notified_at = resolved_at;
