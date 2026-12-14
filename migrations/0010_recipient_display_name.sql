-- Additive only. Existing recipient IDs, credentials, keys and vaults stay unchanged.
ALTER TABLE private_recipients ADD COLUMN name TEXT NOT NULL DEFAULT '';
