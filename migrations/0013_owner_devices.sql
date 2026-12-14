-- Account-bound access to ciphertext only. Decryption material stays in the browser.
CREATE TABLE owner_vault_devices (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES owner_vaults(user_id) ON DELETE CASCADE,
 token_hash TEXT NOT NULL UNIQUE,
 label TEXT NOT NULL,
 created_at INTEGER NOT NULL
);
CREATE INDEX owner_vault_devices_user ON owner_vault_devices(user_id);
