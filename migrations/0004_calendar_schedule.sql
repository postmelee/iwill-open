ALTER TABLE settings ADD COLUMN reflection_months INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN checkin_months INTEGER NOT NULL DEFAULT 0;
ALTER TABLE settings ADD COLUMN reflection_anchor INTEGER;
ALTER TABLE settings ADD COLUMN checkin_anchor INTEGER;
-- Anchors are initialized by the API from the previous interval's start.
-- Existing values matching the old calendar presets become calendar schedules.
