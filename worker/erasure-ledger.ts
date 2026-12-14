export const ERASURE_RETENTION_MS=30*86400000;
/** Apply approved account erasures before any restored DB may serve or send. */
export async function applyErasures(db:D1Database,ledger:D1Database){
 let after='';
 for(;;){
  const rows=await ledger.prepare('SELECT user_id FROM erasure_requests WHERE user_id>? ORDER BY user_id LIMIT 50').bind(after).all<{user_id:string}>();
  const ids=rows.results.map(r=>r.user_id);
  if(ids.length){const marks=ids.map(()=>'?').join(',');await db.batch([
   db.prepare(`DELETE FROM private_mail_receipts WHERE provider_id IN (SELECT provider_id FROM private_mail_outbox WHERE user_id IN (${marks}))`).bind(...ids),
   db.prepare(`DELETE FROM oauth_states WHERE delete_user IN (${marks})`).bind(...ids),
   db.prepare(`DELETE FROM users WHERE id IN (${marks})`).bind(...ids)
  ]);}
  if(rows.results.length<50)return;after=rows.results[rows.results.length-1].user_id;
 }
}
