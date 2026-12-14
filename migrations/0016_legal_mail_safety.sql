-- Additive: no existing content, key, recipient, job or schedule is modified.
CREATE TABLE legal_acceptances (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 version TEXT NOT NULL, scope TEXT NOT NULL CHECK(scope IN ('preview','published')),
 accepted_at INTEGER NOT NULL, locale TEXT NOT NULL,
 adult INTEGER NOT NULL CHECK(adult=1), terms INTEGER NOT NULL CHECK(terms=1),
 privacy_read INTEGER NOT NULL CHECK(privacy_read=1),
 PRIMARY KEY(user_id,version,scope)
);
-- Short-lived pseudonymous counters deliberately survive account deletion to
-- prevent delete/recreate bypass. No plaintext address, content or credential.
CREATE TABLE mail_budget_events (
 id TEXT PRIMARY KEY, category TEXT NOT NULL, owner_hash TEXT NOT NULL,
 address_hash TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX mail_budget_time ON mail_budget_events(category,created_at);
CREATE INDEX mail_budget_owner ON mail_budget_events(owner_hash,created_at);
CREATE INDEX mail_budget_address ON mail_budget_events(address_hash,created_at);
CREATE TABLE mail_preference_tokens (
 hash TEXT PRIMARY KEY, address_hash TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE mail_suppressions (
 address_hash TEXT PRIMARY KEY, scope TEXT NOT NULL CHECK(scope IN ('invitations','all')),
 created_at INTEGER NOT NULL
);

CREATE TABLE recipient_legal_acceptances (
 recipient_id TEXT NOT NULL REFERENCES private_recipients(id) ON DELETE CASCADE,
 version TEXT NOT NULL, scope TEXT NOT NULL CHECK(scope IN ('preview','published')),
 accepted_at INTEGER NOT NULL, locale TEXT NOT NULL,
 adult INTEGER NOT NULL CHECK(adult=1), terms INTEGER NOT NULL CHECK(terms=1),
 privacy_read INTEGER NOT NULL CHECK(privacy_read=1),
 PRIMARY KEY(recipient_id,version,scope)
);
