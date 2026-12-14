-- Opt-in only: existing encrypted jobs and preview deliveries are never sent.
ALTER TABLE private_jobs ADD COLUMN mail_enabled INTEGER NOT NULL DEFAULT 0;
CREATE TABLE private_mail_outbox (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 job_id TEXT,
 activity_at INTEGER,
 recipient_id TEXT,
 kind TEXT NOT NULL,
 notice TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending',
 created_at INTEGER NOT NULL,
 first_attempt INTEGER,
 next_attempt INTEGER NOT NULL DEFAULT 0,
 lease_until INTEGER NOT NULL DEFAULT 0,
 attempts INTEGER NOT NULL DEFAULT 0,
 provider_id TEXT,
 accepted_at INTEGER,
 error TEXT
);
CREATE INDEX private_mail_pending ON private_mail_outbox(user_id,status,next_attempt);
