-- Preserve existing sharing snapshots as fixed selections.
ALTER TABLE private_jobs ADD COLUMN version_mode TEXT NOT NULL DEFAULT 'fixed';
ALTER TABLE private_jobs ADD COLUMN source_id TEXT;
ALTER TABLE private_jobs ADD COLUMN source_created_at INTEGER;
