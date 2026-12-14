-- Additive only; existing content, credentials and sharing settings are unchanged.
ALTER TABLE oauth_states ADD COLUMN delete_user TEXT;
ALTER TABLE oauth_states ADD COLUMN delete_session TEXT;
CREATE TABLE account_delete_tickets (
 hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 session_hash TEXT NOT NULL, expires_at INTEGER NOT NULL
);
ALTER TABLE owner_vaults ADD COLUMN deleted_sources TEXT NOT NULL DEFAULT '[]';
-- Minimal scheduling safety state, not email history. Prevents history expiry
-- from resuming a bounced job or resending a completed stage.
CREATE TABLE private_mail_guards (
 id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 job_id TEXT, activity_at INTEGER, kind TEXT NOT NULL, schedule_id TEXT,
 outcome TEXT NOT NULL
);
DROP VIEW private_mail_status;
CREATE VIEW private_mail_status AS
 SELECT o.*,COALESCE((SELECT r.outcome FROM private_mail_receipts r WHERE r.provider_id=o.provider_id ORDER BY r.priority DESC,r.received_at DESC LIMIT 1),o.status) AS delivery_status FROM private_mail_outbox o
 UNION ALL
 SELECT id,user_id,job_id,activity_at,NULL,kind,'',outcome,0,NULL,0,0,0,NULL,NULL,NULL,schedule_id,NULL,outcome FROM private_mail_guards;
