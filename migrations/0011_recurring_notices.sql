-- Opt-in notice schedules only. No will content, recipient keys or existing settings are moved.
CREATE TABLE private_reminder_settings (
 user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
 revision TEXT NOT NULL,
 timezone TEXT NOT NULL,
 reflection_enabled INTEGER NOT NULL DEFAULT 0,
 reflection_days INTEGER NOT NULL DEFAULT 30,
 reflection_months INTEGER NOT NULL DEFAULT 1,
 reflection_anchor INTEGER NOT NULL,
 next_reflection_at INTEGER NOT NULL,
 checkin_enabled INTEGER NOT NULL DEFAULT 0,
 checkin_days INTEGER NOT NULL DEFAULT 7,
 checkin_months INTEGER NOT NULL DEFAULT 0,
 checkin_anchor INTEGER NOT NULL,
 next_checkin_at INTEGER NOT NULL
);
ALTER TABLE private_mail_outbox ADD COLUMN schedule_id TEXT;
ALTER TABLE private_mail_outbox ADD COLUMN scheduled_for INTEGER;
CREATE INDEX private_mail_schedule ON private_mail_outbox(user_id,schedule_id,kind);
ALTER TABLE oauth_states ADD COLUMN return_page TEXT NOT NULL DEFAULT 'write';
