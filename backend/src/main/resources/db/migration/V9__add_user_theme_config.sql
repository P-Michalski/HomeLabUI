-- The appearance a user picked (theme and custom theme options), as JSON, so it follows them to every device.
ALTER TABLE users ADD COLUMN theme_config TEXT;
