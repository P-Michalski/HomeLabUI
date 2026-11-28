-- When the user finished or skipped the first-login tour. Accounts that existed before the tour count as done:
-- their owners know the app, and can still start the tour from the account menu.
ALTER TABLE users ADD COLUMN onboarding_completed_at TIMESTAMP WITH TIME ZONE;
UPDATE users SET onboarding_completed_at = CURRENT_TIMESTAMP;
