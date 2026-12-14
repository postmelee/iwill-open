import {livePrivateTick,type MailEnv} from './private-mail';
import {DAY} from './domain';
// No sessions, Google identity, real writing or passkeys belong to this isolated fixture.
export async function mailDiagnostic(e:MailEnv,ownerId:string,action:string){
 const user=`mail-diagnostic-${ownerId}`,rid=`diag-${ownerId}`;
 const q=(sql:string,...args:unknown[])=>e.DB.prepare(sql).bind(...args);
 const mailEnv={...e,MAIL_TEST_RECIPIENTS:'bounced@resend.dev,delivered@resend.dev'};
 if(action==='cleanup'){
  await e.DB.batch([
   q('DELETE FROM private_mail_receipts WHERE provider_id IN (SELECT provider_id FROM private_mail_outbox WHERE user_id=?)',user),
   q('DELETE FROM users WHERE id=? AND google_sub IS NULL',user)
  ]);return {cleaned:true};
 }
 if(action==='start'){
  if(await q('SELECT id FROM users WHERE id=?',user).first())throw Error('diagnostic_exists');
  const activity=Date.now()-90*DAY;
  await e.DB.batch([
   q('INSERT INTO users(id,email,name,locale,created_at,last_activity_at) VALUES (?,?,?,?,?,?)',user,'bounced@resend.dev','Isolated mail diagnostic','en',Date.now(),activity),
   q('INSERT INTO private_recipients(id,user_id,email,invite_hash,expires_at,verified_at) VALUES (?,?,?,?,?,?)',rid,user,'delivered@resend.dev','',0,Date.now()),
   q('INSERT INTO private_jobs(user_id,id,payload,envelopes,inactivity_days,grace_days,activity_at,mail_enabled) VALUES (?,?,?,?,90,7,?,1)',user,crypto.randomUUID(),'{}',JSON.stringify({[rid]:'DIAGNOSTIC-NO-KEY'}),activity)
  ]);
 }else if(action==='recover'){
  const failure=await q("SELECT id FROM private_mail_status WHERE user_id=? AND delivery_status='bounced' LIMIT 1",user).first();
  if(!failure)throw Error('bounce_not_confirmed');
  const activity=Date.now()-90*DAY;
  // Correct address + a NEW snapshot generation; never clear a bounce or replay its event ID.
  await e.DB.batch([
   q('UPDATE users SET email=?,clock_offset=0,last_activity_at=? WHERE id=? AND google_sub IS NULL','delivered@resend.dev',activity,user),
   q('UPDATE private_recipients SET id=? WHERE user_id=?',rid,user),
   q('UPDATE private_jobs SET id=?,activity_at=?,envelopes=?,warning_at=NULL,reminder_at=NULL,released_at=NULL WHERE user_id=?',crypto.randomUUID(),activity,JSON.stringify({[rid]:'DIAGNOSTIC-NO-KEY'}),user)
  ]);
 }else if(action==='advance7'||action==='advance1'||action==='advance365'){
  await q('UPDATE users SET clock_offset=clock_offset+? WHERE id=? AND google_sub IS NULL',(action==='advance7'?7:action==='advance1'?1:365)*DAY,user).run();
 }else if(action!=='check')throw Error('invalid_diagnostic_action');
 const u=await q('SELECT id,clock_offset FROM users WHERE id=? AND google_sub IS NULL',user).first<{id:string;clock_offset:number}>();
 if(!u)throw Error('diagnostic_missing');
 await livePrivateTick(mailEnv,u);
 const job=await q('SELECT id,warning_at,reminder_at,released_at FROM private_jobs WHERE user_id=?',user).first();
 const mails=await q('SELECT kind,delivery_status,attempts,provider_id FROM private_mail_status WHERE user_id=? ORDER BY created_at',user).all();
 return {job,mails:mails.results};
}
