-- When each integration's secret was last changed, when it expires and how often it should be replaced.
ALTER TABLE integrations ADD COLUMN credentials_changed_at TIMESTAMP WITH TIME ZONE;
UPDATE integrations SET credentials_changed_at = COALESCE(updated_at, created_at, CURRENT_TIMESTAMP);
-- The expiry is either entered by an administrator (MANUAL) or read from the service itself (SERVICE).
ALTER TABLE integrations ADD COLUMN credentials_expire_at TIMESTAMP WITH TIME ZONE;
ALTER TABLE integrations ADD COLUMN credentials_expiry_source VARCHAR(10);
-- Replace the secret every this many days; NULL means no rotation policy.
ALTER TABLE integrations ADD COLUMN rotation_days INTEGER;
