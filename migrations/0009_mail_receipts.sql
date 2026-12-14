-- Retain only provider IDs and delivery outcomes, never webhook payloads or addresses.
CREATE TABLE private_mail_receipts (
 id TEXT PRIMARY KEY,
 provider_id TEXT NOT NULL,
 outcome TEXT NOT NULL,
 priority INTEGER NOT NULL,
 received_at INTEGER NOT NULL
);
CREATE INDEX private_mail_receipts_provider ON private_mail_receipts(provider_id,priority);
CREATE VIEW private_mail_status AS
 SELECT o.*,COALESCE((SELECT r.outcome FROM private_mail_receipts r WHERE r.provider_id=o.provider_id ORDER BY r.priority DESC,r.received_at DESC LIMIT 1),o.status) AS delivery_status FROM private_mail_outbox o;
