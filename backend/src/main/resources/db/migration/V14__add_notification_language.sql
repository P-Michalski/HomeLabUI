-- The language notifications are written in: 'pl', 'en', or NULL for the language of the user's account.
ALTER TABLE notification_settings ADD COLUMN language VARCHAR(8);
