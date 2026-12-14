-- Independent from the application DB and never rolled back with it.
-- No email, Google subject, will text, ciphertext or passkeys.
CREATE TABLE erasure_requests (
 user_id TEXT PRIMARY KEY,
 requested_at INTEGER NOT NULL
);
CREATE INDEX erasure_requested_at ON erasure_requests(requested_at);
