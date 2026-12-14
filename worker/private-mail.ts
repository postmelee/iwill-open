import {mailSuppressed,reserveMail,preferenceToken,addressHash,normalizeAddress,suppressFailedAddress} from './mail-safety';
import {encrypt,decrypt} from './crypto';
import {sendResendNotice,type ResendEnv} from './resend';
import {renderNotice,type Notice} from './mail-notice';
import {DAY} from './domain';
export type MailEnv=ResendEnv&{DB:D1Database;ENCRYPTION_KEY:string};
const q=(e:MailEnv,s:string,...a:unknown[])=>e.DB.prepare(s).bind(...a);
export {mailAllowed} from './resend';
export async function mailInsert(e:MailEnv,user:string,n:Notice,id:string,job:string|null=null,activity:number|null=null,guard='1',args:unknown[]=[],schedule?:{id:string;due:number}){
 renderNotice(e.APP_ORIGIN,n);
 if(!await q(e,'SELECT id FROM private_mail_outbox WHERE id=?',id).first())n={...n,preferenceToken:await preferenceToken(e,n.recipient)};
 renderNotice(e.APP_ORIGIN,n); // Validate before persisting. Never accept caller-supplied content.
 return q(e,`INSERT OR IGNORE INTO private_mail_outbox(id,user_id,job_id,activity_at,recipient_id,kind,notice,created_at,schedule_id,scheduled_for) SELECT ?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM private_mail_guards WHERE id=?) AND (${guard})`,id,user,job,activity,n.recipientId||null,n.kind,await encrypt(JSON.stringify(n),e.ENCRYPTION_KEY),Date.now(),schedule?.id||null,schedule?.due??null,id,...args);
}
async function eligible(e:MailEnv,r:any){
 if(!await q(e,'SELECT id FROM users WHERE id=?',r.user_id).first())return false;
 if(r.kind==='reflection'||r.kind==='checkin'){
  // Explicit owner-only preview, independent of recurring schedules and sharing jobs.
  if(r.schedule_id===null&&r.job_id===null&&r.id.startsWith(`preview-${r.user_id}-${r.kind}-`))return true;
  const s=await q(e,`SELECT s.user_id FROM private_reminder_settings s JOIN users u ON u.id=s.user_id WHERE s.user_id=? AND s.revision=? AND s.${r.kind}_enabled=1 AND s.next_${r.kind}_at>?`,r.user_id,r.schedule_id,r.scheduled_for).first();
  if(!s)return false;
  return !await q(e,"SELECT id FROM private_mail_status WHERE user_id=? AND schedule_id=? AND kind=? AND delivery_status IN ('bounced','failed','suppressed','complained') LIMIT 1",r.user_id,r.schedule_id,r.kind).first();
 }

 if(r.kind==='invitation')return !!await q(e,'SELECT id FROM private_recipients WHERE id=? AND user_id=? AND credential IS NULL AND expires_at>?',r.recipient_id,r.user_id,Date.now()).first();
 const j=await q(e,'SELECT j.* FROM private_jobs j JOIN users u ON u.id=j.user_id WHERE j.id=? AND j.user_id=? AND j.mail_enabled=1 AND j.activity_at=? AND u.last_activity_at=j.activity_at',r.job_id,r.user_id,r.activity_at).first<any>();
 if(!j)return false;
 if(await q(e,"SELECT id FROM private_mail_status WHERE job_id=? AND activity_at=? AND delivery_status IN ('bounced','failed','suppressed','complained') LIMIT 1",r.job_id,r.activity_at).first())return false;
 if(r.kind==='release')return j.released_at!==null&&!!JSON.parse(j.envelopes)[r.recipient_id]&&!!await q(e,'SELECT id FROM private_recipients WHERE id=? AND user_id=? AND verified_at IS NOT NULL',r.recipient_id,r.user_id).first();
 return j.released_at===null&&(r.kind==='warning'?j.warning_at===null:j.warning_at!==null&&j.reminder_at===null);
}
/** Only the new, encrypted notice outbox is eligible. Legacy previews are never read. */
export async function dispatchMail(e:MailEnv,user:string,fetcher:typeof fetch=fetch,eventId:string|null=null){
 if(e.MAIL_SEND_ENABLED!=='true')return;
 const now=Date.now();
 const rows=await q(e,"SELECT * FROM private_mail_outbox WHERE user_id=? AND status='pending' AND next_attempt<=? AND lease_until<=? AND (? IS NULL OR id=?) ORDER BY created_at LIMIT 20",user,now,now,eventId,eventId).all<any>();
 for(const r of rows.results){
  if(!await eligible(e,r)){await q(e,"UPDATE private_mail_outbox SET status='cancelled',notice='' WHERE id=? AND status='pending'",r.id).run();continue;}
  // Stop well before Resend's 24-hour deduplication window. Never generate a new retry ID.
  if(r.first_attempt!==null&&now-r.first_attempt>=23*3600000){await q(e,"UPDATE private_mail_outbox SET status='failed',error='retry_window_expired' WHERE id=? AND status='pending'",r.id).run();continue;}
  const claim=await q(e,"UPDATE private_mail_outbox SET lease_until=? WHERE id=? AND status='pending' AND lease_until<=?",now+120000,r.id,now).run();
  if(!claim.meta.changes)continue;
  try{
   // Recheck after claiming: cancelled/replaced jobs must not be sent.
   if(!await eligible(e,r)){await q(e,"UPDATE private_mail_outbox SET status='cancelled',notice='' WHERE id=?",r.id).run();continue;}
   const n=JSON.parse(await decrypt(r.notice,e.ENCRYPTION_KEY)) as Notice;
   if(await mailSuppressed(e,n.recipient,n.kind))throw Error('mail_suppressed');
   await reserveMail(e,r.user_id,n.recipient,r.id,r.kind==='invitation'||r.id.startsWith('preview-')?'interactive':'scheduled');
   await q(e,'UPDATE private_mail_outbox SET first_attempt=COALESCE(first_attempt,?),attempts=attempts+1 WHERE id=?',Date.now(),r.id).run();
   const result=await sendResendNotice(e,n,r.id,fetcher);
   await q(e,"UPDATE private_mail_outbox SET status='accepted',provider_id=?,accepted_at=?,error=NULL WHERE id=?",result.id,Date.now(),r.id).run();
   await suppressFailedAddress(e,result.id);
  }catch(err){
   const code=err instanceof Error?err.message:'';
   const retry=['mail_send_uncertain','mail_rate_limited','mail_budget_limited'].includes(code);
   await q(e,'UPDATE private_mail_outbox SET status=?,error=?,next_attempt=?,lease_until=0 WHERE id=?',retry?'pending':'failed',retry?code:code==='mail_suppressed'?'mail_suppressed':'mail_send_rejected',Date.now()+300000,r.id).run();
  }
 }
}
export async function livePrivateTick(e:MailEnv,u:{id:string;clock_offset:number}){
 const j=await q(e,'SELECT j.* FROM private_jobs j JOIN users u ON u.id=j.user_id WHERE j.user_id=? AND j.mail_enabled=1 AND j.released_at IS NULL AND j.activity_at=u.last_activity_at',u.id).first<any>();
 if(!j){await dispatchMail(e,u.id);return;}
 const n=Date.now()+u.clock_offset;
 const owner=await q(e,'SELECT email,locale FROM users WHERE id=?',u.id).first<any>();
 // A later opt-out must also stop a job whose earlier notices already arrived.
 const recipients=await q(e,'SELECT id,email FROM private_recipients WHERE user_id=?',u.id).all<{id:string;email:string}>();
 if(await mailSuppressed(e,owner.email,'warning')||(await Promise.all(recipients.results.filter(r=>Object.hasOwn(JSON.parse(j.envelopes),r.id)).map(r=>mailSuppressed(e,r.email,'release')))).some(Boolean))return;
 const addresses=await Promise.all([owner.email,...recipients.results.filter(r=>Object.hasOwn(JSON.parse(j.envelopes),r.id)).map(r=>r.email)].map(email=>addressHash(e,normalizeAddress(email))));
 const guard=`NOT EXISTS (SELECT 1 FROM mail_suppressions WHERE scope='all' AND address_hash IN (${addresses.map(()=>'?').join(',')})) AND NOT EXISTS (SELECT 1 FROM private_mail_status m WHERE m.job_id=? AND m.activity_at=? AND m.delivery_status IN ('bounced','failed','suppressed','complained')) AND EXISTS (SELECT 1 FROM private_jobs j JOIN users u ON u.id=j.user_id WHERE j.id=? AND j.activity_at=? AND u.last_activity_at=j.activity_at AND j.released_at IS NULL AND j.warning_at IS ? AND j.reminder_at IS ?)`;
 const args=[...addresses,j.id,j.activity_at,j.id,j.activity_at,j.warning_at,j.reminder_at];
 const stage=j.warning_at===null?'warning':j.reminder_at===null?'reminder':'release';
 const due=stage==='warning'?n>=j.activity_at+j.inactivity_days*DAY:stage==='reminder'?n>=j.warning_at+Math.floor(j.grace_days/2)*DAY:n>=j.warning_at+j.grace_days*DAY&&n>=j.reminder_at+DAY;
 if(due){
  const event=`${j.id}-${j.activity_at}-${stage}`;
  if(stage==='release'){
   const rs=await q(e,'SELECT id,email FROM private_recipients WHERE user_id=? AND verified_at IS NOT NULL',u.id).all<any>();
   // Reserve the complete final batch before unlocking it; quota exhaustion cannot release silently.
   try{for(const r of rs.results)if(JSON.parse(j.envelopes)[r.id])await reserveMail(e,u.id,r.email,`${event}-${r.id}`,'scheduled');}
   catch(error){if((error as Error).message==='mail_budget_limited')return;throw error;}
   const statements=[];
   for(const r of rs.results)if(JSON.parse(j.envelopes)[r.id])statements.push(await mailInsert(e,u.id,{kind:'release',locale:owner.locale==='ko'?'ko':'en',recipient:r.email,recipientId:r.id},`${event}-${r.id}`,j.id,j.activity_at,guard,args));
   statements.push(q(e,`UPDATE private_jobs SET released_at=? WHERE id=? AND ${guard}`,n,j.id,...args));
   await e.DB.batch(statements);
  }else{
   await (await mailInsert(e,u.id,{kind:stage,locale:owner.locale==='ko'?'ko':'en',recipient:owner.email},event,j.id,j.activity_at,guard,args)).run();
   await dispatchMail(e,u.id);
   // Start each waiting interval only after verified receiving-server delivery. Failed notices block release.
   await q(e,`UPDATE private_jobs SET ${stage==='warning'?'warning_at':'reminder_at'}=? WHERE id=? AND ${guard} AND EXISTS (SELECT 1 FROM private_mail_status WHERE id=? AND delivery_status='delivered')`,n,j.id,...args,event).run();
   return;
  }
 }
 await dispatchMail(e,u.id);
}
