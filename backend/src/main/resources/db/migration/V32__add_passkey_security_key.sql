-- Passkeys added as a hardware security key (a YubiKey or similar), shown apart from the others.
ALTER TABLE passkeys ADD COLUMN security_key BOOLEAN NOT NULL DEFAULT FALSE;
