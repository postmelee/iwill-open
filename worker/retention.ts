type Env={DB:D1Database};
export const RETENTION_MS=30*86400000;
/** Preserve only outcome gates still needed by a live schedule. Never restart mail. */
export async function expireHistory(e:Env,now=Date.now()){
 const q=(sql:string,...a:unknown[])=>e.DB.prepare(sql).bind(...a),cutoff=now-RETENTION_MS;
 await e.DB.batch([
  q(`INSERT OR IGNORE INTO private_mail_guards (id,user_id,job_id,activity_at,kind,schedule_id,outcome)
     SELECT m.id,m.user_id,m.job_id,m.activity_at,m.kind,m.schedule_id,
       CASE WHEN m.delivery_status IN ('delivered','bounced','failed','suppressed','complained','cancelled') THEN m.delivery_status ELSE 'failed' END
     FROM private_mail_status m WHERE m.created_at>0 AND m.created_at<? AND m.lease_until<=?
       AND (EXISTS (SELECT 1 FROM private_jobs j WHERE j.id=m.job_id AND j.activity_at=m.activity_at)
         OR EXISTS (SELECT 1 FROM private_reminder_settings s WHERE s.user_id=m.user_id AND s.revision=m.schedule_id AND m.delivery_status IN ('pending','accepted','delayed','bounced','failed','suppressed','complained')))`,cutoff,now),
  q('DELETE FROM private_mail_receipts WHERE provider_id IN (SELECT provider_id FROM private_mail_outbox WHERE created_at<? AND lease_until<=?)',cutoff,now),
  q('DELETE FROM private_mail_outbox WHERE created_at<? AND lease_until<=?',cutoff,now),
  q('DELETE FROM private_mail_receipts WHERE received_at<?',cutoff),
  q(`DELETE FROM private_mail_guards WHERE NOT EXISTS (SELECT 1 FROM private_jobs j WHERE j.id=private_mail_guards.job_id AND j.activity_at=private_mail_guards.activity_at)
    AND NOT EXISTS (SELECT 1 FROM private_reminder_settings s WHERE s.user_id=private_mail_guards.user_id AND s.revision=private_mail_guards.schedule_id)`),
  q('DELETE FROM mail_budget_events WHERE created_at<?',cutoff),
  q('DELETE FROM mail_preference_tokens WHERE expires_at<?',now),
  q('DELETE FROM events WHERE created_at<?',cutoff),
  q('DELETE FROM deliveries WHERE created_at<?',cutoff),
  q('DELETE FROM sessions WHERE expires_at<?',now),
  q('DELETE FROM oauth_states WHERE expires_at<?',now),
  q('DELETE FROM tokens WHERE expires_at<?',now),
  q('DELETE FROM private_challenges WHERE expires_at<?',now),
  q('DELETE FROM owner_vault_challenges WHERE expires_at<?',now),
  q('DELETE FROM owner_vault_grants WHERE expires_at<?',now),
  q('DELETE FROM account_delete_tickets WHERE expires_at<?',now)
 ]);
}
