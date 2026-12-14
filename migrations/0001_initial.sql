PRAGMA foreign_keys = ON;
CREATE TABLE users (
 id TEXT PRIMARY KEY, google_sub TEXT UNIQUE, email TEXT NOT NULL, name TEXT NOT NULL,
 locale TEXT NOT NULL DEFAULT 'ko', created_at INTEGER NOT NULL,
 last_activity_at INTEGER NOT NULL, clock_offset INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL);
CREATE TABLE oauth_states (id TEXT PRIMARY KEY, verifier TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE drafts (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, content TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE versions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, content TEXT NOT NULL, label TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX versions_user ON versions(user_id, created_at);
CREATE TABLE settings (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 reflection_days INTEGER NOT NULL DEFAULT 30, checkin_days INTEGER NOT NULL DEFAULT 7,
 inactivity_days INTEGER NOT NULL DEFAULT 90, grace_days INTEGER NOT NULL DEFAULT 7,
 armed INTEGER NOT NULL DEFAULT 0, version_id TEXT,
 next_reflection_at INTEGER NOT NULL, next_checkin_at INTEGER NOT NULL,
 warning_at INTEGER, last_reminder_at INTEGER, released_at INTEGER
);
CREATE TABLE recipients (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL, email TEXT NOT NULL, verified_at INTEGER
);
CREATE TABLE tokens (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 purpose TEXT NOT NULL, recipient_id TEXT, expires_at INTEGER NOT NULL, used_at INTEGER
);
CREATE TABLE deliveries (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 kind TEXT NOT NULL, recipient TEXT NOT NULL, subject TEXT NOT NULL, content TEXT NOT NULL,
 action_url TEXT, created_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'preview'
);
CREATE INDEX deliveries_user ON deliveries(user_id, created_at);
CREATE TABLE events (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, created_at INTEGER NOT NULL);
