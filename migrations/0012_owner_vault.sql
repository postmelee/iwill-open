-- Independent owner backup; never changes recipient credentials or sharing jobs.
CREATE TABLE owner_vaults (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 id TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, recovery_box TEXT NOT NULL,
 recovery_hash TEXT NOT NULL, payload TEXT NOT NULL,
 revision INTEGER NOT NULL DEFAULT 1, updated_at INTEGER NOT NULL
);
CREATE TABLE owner_vault_keys (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES owner_vaults(user_id) ON DELETE CASCADE,
 label TEXT NOT NULL, credential TEXT NOT NULL, wrapped_key TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE owner_vault_challenges (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 purpose TEXT NOT NULL, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE owner_vault_grants (
 hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES owner_vaults(user_id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
