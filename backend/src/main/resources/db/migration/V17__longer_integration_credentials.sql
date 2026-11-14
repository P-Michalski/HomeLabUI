-- Login details can now hold PEM certificates and a key (TLS with a client certificate, e.g. the Docker Engine API),
-- which encrypted are longer than 2048 characters.
ALTER TABLE integrations ALTER COLUMN auth_credentials TYPE TEXT;
