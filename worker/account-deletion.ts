/** Delete only the session-bound account after a short-lived Google confirmation. */
export async function deleteAccount(db:D1Database,user:string,ticketHash:string,sessionHash:string,now=Date.now(),ledger?:D1Database){
 const q=(sql:string,...a:unknown[])=>db.prepare(sql).bind(...a);
 const guard='EXISTS (SELECT 1 FROM account_delete_tickets WHERE hash=? AND user_id=? AND session_hash=? AND expires_at>?)';
 // Journal the authenticated request BEFORE deletion, outside the DB's restore boundary.
 // A failed journal write leaves the account intact; a DB failure is retried by cron.
 if(ledger){
  if(!await q(`SELECT hash FROM account_delete_tickets WHERE hash=? AND user_id=? AND session_hash=? AND expires_at>?`,ticketHash,user,sessionHash,now).first())return false;
  await ledger.prepare('INSERT INTO erasure_requests(user_id,requested_at) VALUES (?,?) ON CONFLICT(user_id) DO NOTHING').bind(user,now).run();
 }
 const result=await db.batch([
  q(`DELETE FROM private_mail_receipts WHERE provider_id IN (SELECT provider_id FROM private_mail_outbox WHERE user_id=?) AND ${guard}`,user,ticketHash,user,sessionHash,now),
  q(`DELETE FROM oauth_states WHERE delete_user=? AND ${guard}`,user,ticketHash,user,sessionHash,now),
  q(`DELETE FROM users WHERE id=? AND ${guard}`,user,ticketHash,user,sessionHash,now)
 ]);
 return result[2].meta.changes>0;
}
