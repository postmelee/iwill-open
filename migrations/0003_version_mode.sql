-- Existing selections remain fixed until the user chooses latest.
ALTER TABLE settings ADD COLUMN version_mode TEXT NOT NULL DEFAULT 'fixed'
 CHECK (version_mode IN ('fixed', 'latest'));
