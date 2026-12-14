-- Existing accounts and in-flight OAuth requests retain Korea time.
ALTER TABLE settings ADD COLUMN timezone TEXT NOT NULL DEFAULT 'Asia/Seoul';
ALTER TABLE oauth_states ADD COLUMN timezone TEXT NOT NULL DEFAULT 'Asia/Seoul';
