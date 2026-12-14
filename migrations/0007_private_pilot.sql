CREATE TABLE private_recipients (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 email TEXT NOT NULL, invite_hash TEXT NOT NULL, expires_at INTEGER NOT NULL,
 credential TEXT, public_key TEXT, vault TEXT, verified_at INTEGER
);
CREATE TABLE private_challenges (
 id TEXT PRIMARY KEY, recipient_id TEXT NOT NULL REFERENCES private_recipients(id) ON DELETE CASCADE,
 purpose TEXT NOT NULL, challenge TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE private_jobs (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL, envelopes TEXT NOT NULL,
 inactivity_days INTEGER NOT NULL, grace_days INTEGER NOT NULL,
 activity_at INTEGER NOT NULL, warning_at INTEGER, reminder_at INTEGER, released_at INTEGER
);
