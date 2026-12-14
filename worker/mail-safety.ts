import {hash,randomToken,decrypt} from './crypto';
export type SafetyEnv={DB:D1Database;ENCRYPTION_KEY:string};
const DAY=86400000;
const q=(e:SafetyEnv,s:string,...a:unknown[])=>e.DB.prepare(s).bind(...a);
export const normalizeAddress=(s:string)=>s.trim().toLowerCase();
export async function addressHash(e:SafetyEnv,value:string){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(e.ENCRYPTION_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode('iwill-mail-safety-v1:'+value)))).map(b=>b.toString(16).padStart(2,'0')).join('');
}
export async function mailSuppressed(e:SafetyEnv,email:string,kind:string){
 const row=await q(e,'SELECT scope FROM mail_suppressions WHERE address_hash=?',await addressHash(e,normalizeAddress(email))).first<{scope:string}>();
 return !!row&&(row.scope==='all'||kind==='invitation');
}
/** One conditional INSERT is atomic in D1/SQLite, including concurrent requests.
 * Rolling windows, not midnight buckets. Retrying an event consumes no new quota.
 * A reservation is conservative: failures consume quota; no overbooking refunds.
 */
export async function reserveMail(e:SafetyEnv,user:string,email:string,event:string,category:'invite'|'interactive'|'scheduled',time=Date.now()){
 const account=await q(e,'SELECT email FROM users WHERE id=?',user).first<{email:string}>();
 if(!account)throw Error('mail_owner_missing');
 const owner=await addressHash(e,'owner:'+normalizeAddress(account.email)),address=await addressHash(e,normalizeAddress(email));
 const prior=await q(e,'SELECT owner_hash,address_hash,category,created_at FROM mail_budget_events WHERE id=?',event).first<any>();
 if(prior){if(prior.owner_hash!==owner||prior.address_hash!==address||prior.category!==category)throw Error('mail_event_mismatch');if(prior.created_at>time-DAY)return;} // Old unsent reservations must re-enter today's budget.
 const invite=category==='invite';
 const clauses:[string,unknown[],number][]=invite?[
  ['category=\'invite\' AND owner_hash=? AND created_at>?',[owner,time-3600000],3],
  ['category=\'invite\' AND owner_hash=? AND created_at>?',[owner,time-DAY],10],
  ['category=\'invite\' AND address_hash=? AND created_at>?',[address,time-DAY],1],
  ['category=\'invite\' AND created_at>?',[time-DAY],20]
 ]:[
  ['category<>\'invite\' AND created_at>?',[time-DAY],90],
  ['category<>\'invite\' AND created_at>?',[time-30*DAY],2900],
  ['category<>\'invite\' AND owner_hash=? AND created_at>?',[owner,time-DAY],30],
  ['category<>\'invite\' AND address_hash=? AND created_at>?',[address,time-DAY],10],
 ];
 if(category==='interactive')clauses.push(["category='interactive' AND created_at>?",[time-DAY],40]);
 const conditions=clauses.map(([where,,limit])=>`(SELECT COUNT(*) FROM mail_budget_events WHERE id<>? AND (${where}))<${limit}`).join(' AND ');
 const result=await q(e,`INSERT INTO mail_budget_events(id,category,owner_hash,address_hash,created_at) SELECT ?,?,?,?,? WHERE ${conditions} ON CONFLICT(id) DO UPDATE SET created_at=excluded.created_at WHERE mail_budget_events.created_at<=? AND mail_budget_events.owner_hash=excluded.owner_hash AND mail_budget_events.address_hash=excluded.address_hash AND mail_budget_events.category=excluded.category`,event,category,owner,address,time,...clauses.flatMap(([,args])=>[event,...args]),time-DAY).run();
 if(!result.meta.changes){
  const raced=await q(e,'SELECT owner_hash,address_hash,category,created_at FROM mail_budget_events WHERE id=?',event).first<any>();
  if(!raced||raced.owner_hash!==owner||raced.address_hash!==address||raced.category!==category||raced.created_at<=time-DAY)throw Error(invite?'invitation_rate_limited':'mail_budget_limited');
 }
}
export async function preferenceToken(e:SafetyEnv,email:string){
 const token=randomToken();
 await q(e,'INSERT INTO mail_preference_tokens VALUES (?,?,?)',await hash(token),await addressHash(e,normalizeAddress(email)),Date.now()+180*DAY).run();
 return token;
}
export async function preferenceAddress(e:SafetyEnv,token:unknown){
 if(typeof token!=='string'||!/^[-_a-zA-Z0-9]{43}$/.test(token))return null;
 return q(e,'SELECT address_hash FROM mail_preference_tokens WHERE hash=? AND expires_at>?',await hash(token),Date.now()).first<{address_hash:string}>();
}

/** Only a verified provider receipt matched to our encrypted outbox can suppress an address. */
export async function suppressFailedAddress(e:SafetyEnv,provider:string){
 const row=await q(e,"SELECT notice FROM private_mail_status WHERE provider_id=? AND delivery_status IN ('bounced','complained','suppressed') LIMIT 1",provider).first<{notice:string}>();
 if(!row?.notice)return;
 const n=JSON.parse(await decrypt(row.notice,e.ENCRYPTION_KEY));
 if(typeof n.recipient!=='string')return;
 await q(e,"INSERT INTO mail_suppressions VALUES (?,'all',?) ON CONFLICT(address_hash) DO UPDATE SET scope='all',created_at=excluded.created_at",await addressHash(e,normalizeAddress(n.recipient)),Date.now()).run();
}
