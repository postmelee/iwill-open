import {signupRegionExcluded} from '../shared/availability';
import {legalState,acceptLegal,needsLegal,legalConfig} from './legal';
import {canonicalResponse} from './canonical-origin';
import {preferenceAddress} from './mail-safety';
import {applyErasures,ERASURE_RETENTION_MS} from './erasure-ledger';
import {deleteAccount} from './account-deletion';
import {expireHistory} from './retention';
import {loginReturn} from '../shared/login-return';
import {receiveMailWebhook} from './mail-webhook';
import {allowedTester,legacyWriteBlocked} from './access';
import {privatePublic,privateOwner,privateTick} from './private';
import {ownerVault} from './owner-vault';
import {bodyLimit} from 'hono/body-limit';
import {VAULT_MAX_REQUEST} from '../shared/owner-vault';
import {savedTitle} from '../shared/writing';
import {DEFAULT_TIMEZONE,validTimezone} from '../shared/timezone';
import {calendarMonths,calendarDate,nextCalendarDate,maxCheckinDays} from '../shared/calendar';
import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { DAY, plan, validateSettings, type Schedule } from './domain';
import { hash, randomToken, encrypt, decrypt } from './crypto';

type Env = { LEGAL_ENFORCEMENT?:string; DB: D1Database; ERASURE_DB?:D1Database; RESTORE_MODE?:string; ASSETS: Fetcher; LOCAL_DEMO: string; APP_ORIGIN: string; ENCRYPTION_KEY: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string; APP_ENV?:string; TESTER_EMAILS?:string; LEGACY_WRITES?:string; MAIL_SEND_ENABLED?:string;PUBLIC_MAIL_ENABLED?:string;RESEND_API_KEY?:string;RESEND_WEBHOOK_SECRET?:string;MAIL_TEST_RECIPIENTS?:string; AUTH_LIMITER?:{limit:(input:{key:string})=>Promise<{success:boolean}>} };
type User = {id:string; email:string; name:string; locale:string; last_activity_at:number; clock_offset:number};
const app = new Hono<{Bindings: Env; Variables: {user:User}}>();
const id = () => crypto.randomUUID();
const now = (u:User) => Date.now()+u.clock_offset;
const q = (e:Env,sql:string,...args:unknown[])=>e.DB.prepare(sql).bind(...args);
const local = (e:Env) => e.LOCAL_DEMO === 'true' && ['127.0.0.1','localhost'].includes(new URL(e.APP_ORIGIN).hostname);
const log = (e:Env,u:User,kind:string)=>q(e,'INSERT INTO events VALUES (?, ?, ?, ?)',id(),u.id,kind,now(u));
async function activity(e:Env,u:User,kind='checkin') {
 await e.DB.batch([
  q(e,'UPDATE users SET last_activity_at=? WHERE id=?',now(u),u.id),
  q(e,'UPDATE settings SET warning_at=NULL,last_reminder_at=NULL,armed=CASE WHEN released_at IS NULL THEN armed ELSE 0 END WHERE user_id=?',u.id),
  q(e,'DELETE FROM private_jobs WHERE user_id=? AND released_at IS NOT NULL',u.id),
  q(e,'UPDATE private_jobs SET activity_at=?,warning_at=NULL,reminder_at=NULL WHERE user_id=?',now(u),u.id),
  log(e,u,kind)
 ]);
}
async function session(e:Env,c:any,u:User) {
 const token=randomToken();
 await q(e,'INSERT INTO sessions VALUES (?,?,?)',await hash(token),u.id,Date.now()+7*DAY).run();
 setCookie(c,'iwill_session',token,{httpOnly:true,secure:new URL(e.APP_ORIGIN).protocol==='https:',sameSite:'Lax',path:'/',maxAge:7*86400});
}
async function createUser(e:Env,uid:string,email:string,name:string,sub:string|null,timezone=DEFAULT_TIMEZONE) {
 const n=Date.now();
 await e.DB.batch([
  q(e,'INSERT INTO users (id,google_sub,email,name,created_at,last_activity_at) VALUES (?,?,?,?,?,?)',uid,sub,email,name,n,n),
  q(e,'INSERT INTO settings (user_id,next_reflection_at,next_checkin_at,timezone) VALUES (?,?,?,?)',uid,n+30*DAY,n+7*DAY,timezone)
 ]);
 return await q(e,'SELECT * FROM users WHERE id=?',uid).first<User>() as User;
}
async function previewStatements(e:Env,u:User,kind:string,recipient:string,subject:string,body:string,action?:{purpose:string; recipientId?:string}) {
 let actionUrl:string|null=null;
 const statements:D1PreparedStatement[]=[];
 if(action){
  const token=randomToken();
  statements.push(q(e,'INSERT INTO tokens (id,user_id,purpose,recipient_id,expires_at) VALUES (?,?,?,?,?)',await hash(token),u.id,action.purpose,action.recipientId??null,now(u)+30*DAY));
  actionUrl=`${e.APP_ORIGIN}/?action=${action.purpose}&token=${encodeURIComponent(token)}`;
 }
 // The complete preview, including bearer links, is encrypted at rest.
 statements.push(q(e,'INSERT INTO deliveries (id,user_id,kind,recipient,subject,content,created_at) VALUES (?,?,?,?,?,?,?)',id(),u.id,kind,recipient,subject,await encrypt(JSON.stringify({body,actionUrl,...(kind==='invitation'?{aboutUrl:`${e.APP_ORIGIN}/#about`,faqUrl:`${e.APP_ORIGIN}/#faq`}:{})}),e.ENCRYPTION_KEY),now(u)));
 return statements;
}
type CalendarSchedule=Schedule&{timezone:string;reflection_months:number;checkin_months:number;reflection_anchor:number;checkin_anchor:number};
async function loadSettings(e:Env,userId:string):Promise<CalendarSchedule> {
 const s=await q(e,'SELECT * FROM settings WHERE user_id=?',userId).first<CalendarSchedule>();
 if(!s)throw new Error('Missing settings');
 if(s.reflection_anchor!=null&&s.checkin_anchor!=null)return s;
 const rm=calendarMonths[s.reflection_days]||0,cm=calendarMonths[s.checkin_days]||0;
 const ra=s.next_reflection_at-s.reflection_days*DAY,ca=s.next_checkin_at-s.checkin_days*DAY;
 await q(e,`UPDATE settings SET reflection_months=?,checkin_months=?,reflection_anchor=?,checkin_anchor=?,next_reflection_at=?,next_checkin_at=?,inactivity_days=? WHERE user_id=? AND reflection_anchor IS NULL`,
 rm,cm,ra,ca,rm?calendarDate(ra,rm,s.timezone):s.next_reflection_at,cm?calendarDate(ca,cm,s.timezone):s.next_checkin_at,Math.max(s.inactivity_days,maxCheckinDays(s.checkin_days,cm)+1),userId).run();
 return await q(e,'SELECT * FROM settings WHERE user_id=?',userId).first<CalendarSchedule>() as CalendarSchedule;
}
function sharingVersion(e:Env,userId:string,s:Pick<Schedule,'version_mode'|'version_id'>) {
 // Insertion order also remains correct when the local test clock is reset.
 return s.version_mode==='latest'
  ?q(e,'SELECT id,content FROM versions WHERE user_id=? ORDER BY rowid DESC LIMIT 1',userId).first<{id:string;content:string}>()
  :q(e,'SELECT id,content FROM versions WHERE id=? AND user_id=?',s.version_id,userId).first<{id:string;content:string}>();
}
async function scheduler(e:Env,u:User) {
 // This MVP deliberately has no live email transport.
 if(!local(e)) return;
 const owner=id();
 const lock=await q(e,'INSERT INTO scheduler_locks VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET owner=excluded.owner,expires_at=excluded.expires_at WHERE scheduler_locks.expires_at<?',u.id,owner,Date.now()+60000,Date.now()).run();
 if(!lock.meta.changes)return;
 try {
 u=await q(e,'SELECT * FROM users WHERE id=?',u.id).first<User>() as User;
 await privateTick(e,u);
 const s=await loadSettings(e,u.id);
 if(!s)return;
 const ko=u.locale==='ko', n=now(u);
 for(const step of plan(s,u.last_activity_at,n)){
  if(step==='reflection'){
   const version=await sharingVersion(e,u.id,s);
   const body=version?await decrypt(version.content,e.ENCRYPTION_KEY):(ko?'아직 전달할 유언장이 없습니다. 유언장을 저장하고 전달할 유언장으로 선택해주세요.':'No will has been selected. Save a will and select it for sharing.');
   await e.DB.batch([...(await previewStatements(e,u,step,u.email,ko?'저장한 유언장을 다시 읽어보세요.':'Review your saved will.',body,{purpose:'checkin'})),q(e,'UPDATE settings SET next_reflection_at=? WHERE user_id=?',s.reflection_months?nextCalendarDate(s.reflection_anchor,s.reflection_months,n,s.timezone):n+s.reflection_days*DAY,u.id)]);
  } else if(step==='checkin'){
   const name=u.id.startsWith('local-')?(ko?'방문자':'Hello'):u.name;
   await e.DB.batch([...(await previewStatements(e,u,step,u.email,ko?`${name}님, 잘 지내고 계신가요?`:`${name}, how have you been?`,ko?'잘 지내고 있다면 확인 버튼을 눌러주세요.':'Use the confirmation button to let us know you are here.',{purpose:'checkin'})),q(e,'UPDATE settings SET next_checkin_at=? WHERE user_id=?',s.checkin_months?nextCalendarDate(s.checkin_anchor,s.checkin_months,n,s.timezone):n+s.checkin_days*DAY,u.id)]);
  } else if(step==='warning'||step==='reminder'){
   await e.DB.batch([...(await previewStatements(e,u,step,u.email,ko?'설정한 무응답 기한이 지났습니다.':'Your inactivity period has elapsed.',ko?`활동이 확인되지 않으면 선택한 유언장이 전달됩니다. 유예기간은 ${s.grace_days}일이며 확인하면 대기가 취소됩니다.`:`If you do not check in, your selected will is shared with your recipients. The grace period is ${s.grace_days} days. Checking in cancels the pending release.`,{purpose:'checkin'})),q(e,`UPDATE settings SET ${step==='warning'?'warning_at':'last_reminder_at'}=? WHERE user_id=? AND armed=1 AND EXISTS (SELECT 1 FROM users WHERE id=? AND last_activity_at=?)`,n,u.id,u.id,u.last_activity_at)]);
  } else {
   const version=await sharingVersion(e,u.id,s);
   if(!version)continue;
   const recipients=await q(e,'SELECT * FROM recipients WHERE user_id=? AND verified_at IS NOT NULL',u.id).all<{id:string;email:string}>();
   // Recheck the resolved version inside the batch: a newly saved version or
   // selection change during encryption must cancel this release.
   const guard=`user_id=? AND released_at IS NULL AND armed=1 AND version_mode=? AND version_id IS ? AND warning_at=? AND last_reminder_at=? AND EXISTS (SELECT 1 FROM users WHERE id=? AND last_activity_at=?) AND (version_mode='fixed' OR ?=(SELECT id FROM versions WHERE user_id=? ORDER BY rowid DESC LIMIT 1))`;
   const args=[u.id,s.version_mode,s.version_id,s.warning_at,s.last_reminder_at,u.id,u.last_activity_at,version.id,u.id];
   const statements:D1PreparedStatement[]=[];
   for(const r of recipients.results){
    const body=`${ko?'설정된 기간 동안 응답이 없어 전달된 글입니다. 사망을 확인한 알림이 아닙니다.':'Shared after the chosen period without a response. This is not a confirmation of death.'}\n\n${await decrypt(version.content,e.ENCRYPTION_KEY)}`;
    const content=await encrypt(JSON.stringify({body,actionUrl:null}),e.ENCRYPTION_KEY);
    statements.push(q(e,`INSERT INTO deliveries (id,user_id,kind,recipient,subject,content,created_at) SELECT ?,?,?,?,?,?,? FROM settings WHERE ${guard} AND EXISTS (SELECT 1 FROM recipients WHERE id=? AND verified_at IS NOT NULL)`,id(),u.id,step,r.email,ko?`${u.name}님이 남겨둔 글`:`A will shared by ${u.name}`,content,n,...args,r.id));
   }
   statements.push(q(e,`INSERT INTO events SELECT ?,?,?,? FROM settings WHERE ${guard}`,id(),u.id,'released',n,...args));
   statements.push(q(e,`UPDATE settings SET released_at=? WHERE ${guard}`,n,...args));
   await e.DB.batch(statements);
  }
 }
 } finally {
  await q(e,'DELETE FROM scheduler_locks WHERE user_id=? AND owner=?',u.id,owner).run();
 }
}
app.use('/api/*',async(c,next)=>{
 if(c.env.RESTORE_MODE==='true')return c.json({error:'maintenance'},503);
 c.header('Cache-Control','no-store');
 c.header('Referrer-Policy','no-referrer');
 c.header('X-Content-Type-Options','nosniff');
 if(c.req.path!=='/api/mail/webhook' && !['GET','HEAD','OPTIONS'].includes(c.req.method) && c.req.header('Origin')!==c.env.APP_ORIGIN)
  return c.json({error:'origin_rejected'},403);
 if(legacyWriteBlocked(c.env,c.req.path,c.req.method))return c.json({error:'legacy_writes_disabled'},403);
 if(c.env.AUTH_LIMITER&&(c.req.path.startsWith('/api/auth/')||c.req.path.startsWith('/api/private/')||c.req.path==='/api/mail/preferences')){const result=await c.env.AUTH_LIMITER.limit({key:c.req.header('CF-Connecting-IP')||'unknown'});if(!result.success)return c.json({error:'rate_limited'},429);}
 const length=Number(c.req.header('Content-Length')||0);
 const maxSize=c.req.path.startsWith('/api/private/owner/vault/')?VAULT_MAX_REQUEST:150000;
 if(length>maxSize)return c.json({error:'too_large'},413);
 await bodyLimit({maxSize,onError:ctx=>ctx.json({error:'too_large'},413)})(c,next);
});
app.post('/api/mail/webhook',c=>receiveMailWebhook(c.req.raw,c.env));
app.post('/api/mail/preferences',async c=>{
 const b=await c.req.json();const row=await preferenceAddress(c.env,b.token);
 if(!row)return c.json({error:'link_expired'},410);
 if(b.action==='read'){
  const saved=await q(c.env,'SELECT scope FROM mail_suppressions WHERE address_hash=?',row.address_hash).first();
  return c.json({scope:(saved as any)?.scope||null});
 }
 if(!['invitations','all'].includes(b.scope))return c.json({error:'invalid'},400);
 // A bearer link may stop mail, never re-enable it. Re-enabling requires support verification.
 await q(c.env,`INSERT INTO mail_suppressions VALUES (?,?,?) ON CONFLICT(address_hash) DO UPDATE SET scope=CASE WHEN mail_suppressions.scope='all' THEN 'all' ELSE excluded.scope END,created_at=excluded.created_at`,row.address_hash,b.scope,Date.now()).run();
 const saved=await q(c.env,'SELECT scope FROM mail_suppressions WHERE address_hash=?',row.address_hash).first<{scope:string}>();
 return c.json({ok:true,scope:saved?.scope});
});
app.route('/api/private',privatePublic);
app.get('/api/config',c=>c.json({local:local(c.env),google:!!(c.env.GOOGLE_CLIENT_ID&&c.env.GOOGLE_CLIENT_SECRET),legal:legalConfig(c.env),emailMode:c.env.MAIL_SEND_ENABLED!=='true'?'preview':c.env.APP_ENV==='production'&&c.env.PUBLIC_MAIL_ENABLED==='true'&&!c.env.MAIL_TEST_RECIPIENTS?.trim()?'public':'test',environment:c.env.APP_ENV||'local'}));
app.post('/api/auth/demo',async c=>{
 if(!local(c.env))return c.json({error:'disabled'},403);
 const payload=await c.req.json().catch(()=>({}));
 const uid=payload.profile==='test'?'local-test':'local-demo';
 let u=await q(c.env,'SELECT * FROM users WHERE id=?',uid).first<User>();
 if(!u)u=await createUser(c.env,uid,'you@local.test','나',null,validTimezone(payload.timezone)?payload.timezone:DEFAULT_TIMEZONE);
 await activity(c.env,u,'login'); await session(c.env,c,u);
 return c.json({ok:true});
});
app.get('/api/auth/google',async c=>{
 const e=c.env;
 if(!e.GOOGLE_CLIENT_ID||!e.GOOGLE_CLIENT_SECRET)return c.json({error:'google_not_configured'},503);
 const deleting=c.req.query('intent')==='delete';
 const currentToken=getCookie(c,'iwill_session');
 const current=deleting&&currentToken?await q(e,'SELECT u.id,u.google_sub FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>?',await hash(currentToken),Date.now()).first<{id:string;google_sub:string}>():null;
 if(deleting&&!current)return c.redirect('/#storage');
 const state=randomToken(), verifier=randomToken();
 await q(e,'INSERT INTO oauth_states (id,verifier,expires_at,timezone,return_page) VALUES (?,?,?,?,?)',await hash(state),verifier,Date.now()+600000,validTimezone(c.req.query('timezone'))?c.req.query('timezone'):DEFAULT_TIMEZONE,loginReturn(c.req.query('return'))).run();
 if(current)await q(e,'UPDATE oauth_states SET delete_user=?,delete_session=? WHERE id=?',current.id,await hash(currentToken!),await hash(state)).run();
 setCookie(c,'iwill_oauth',state,{httpOnly:true,secure:e.APP_ORIGIN.startsWith('https:'),sameSite:'Lax',path:'/',maxAge:600});
 const challenge=(await hash(verifier)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
 const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 url.search=new URLSearchParams({client_id:e.GOOGLE_CLIENT_ID,redirect_uri:`${e.APP_ORIGIN}/api/auth/callback`,response_type:'code',scope:'openid email profile',state,nonce:state,code_challenge:challenge,code_challenge_method:'S256'}).toString();
 if(deleting)url.searchParams.set('prompt','select_account');
 return c.redirect(url.toString());
});
const jwks=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
app.get('/api/auth/callback',async c=>{
 const e=c.env,state=c.req.query('state'),code=c.req.query('code');
 if(!state||!code||getCookie(c,'iwill_oauth')!==state)return c.redirect('/?auth=failed');
 const saved=await q(e,'DELETE FROM oauth_states WHERE id=? AND expires_at>? RETURNING verifier,timezone,return_page,delete_user,delete_session',await hash(state),Date.now()).first<{verifier:string;timezone:string;return_page:string;delete_user:string|null;delete_session:string|null}>();
 deleteCookie(c,'iwill_oauth');
 if(!saved)return c.redirect('/?auth=failed');
 try {
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:e.GOOGLE_CLIENT_ID!,client_secret:e.GOOGLE_CLIENT_SECRET!,code,code_verifier:saved.verifier,grant_type:'authorization_code',redirect_uri:e.APP_ORIGIN+'/api/auth/callback'})});
  const tokens=await response.json() as {id_token:string};
  const {payload}=await jwtVerify(tokens.id_token,jwks,{issuer:['https://accounts.google.com','accounts.google.com'],audience:e.GOOGLE_CLIENT_ID});
  if(payload.nonce!==state||!payload.sub||payload.email_verified!==true||typeof payload.email!=='string')throw new Error('Invalid identity');
  if(!allowedTester(e,payload.email))return c.redirect('/?auth=not_allowed');
  if(saved.delete_user){
   const token=getCookie(c,'iwill_session');
   const sessionHash=token?await hash(token):'';
   const owner=await q(e,'SELECT u.id FROM users u JOIN sessions s ON s.user_id=u.id WHERE u.id=? AND u.google_sub=? AND s.id=? AND s.expires_at>?',saved.delete_user,payload.sub,sessionHash,Date.now()).first();
   if(!owner||sessionHash!==saved.delete_session)return c.redirect('/#storage?deletion=wrong-account');
   const ticket=randomToken();
   await q(e,'INSERT INTO account_delete_tickets VALUES (?,?,?,?)',await hash(ticket),saved.delete_user,sessionHash,Date.now()+300000).run();
   setCookie(c,'iwill_delete',ticket,{httpOnly:true,secure:e.APP_ORIGIN.startsWith('https:'),sameSite:'Strict',path:'/',maxAge:300});
   return c.redirect('/#storage');
  }
  let u=await q(e,'SELECT * FROM users WHERE google_sub=?',payload.sub).first<User>();
  if(!u&&signupRegionExcluded(c.req.raw.cf?.country))return c.redirect('/?auth=region_unavailable');
  if(!u)u=await createUser(e,id(),payload.email,String(payload.name||payload.email),payload.sub,saved.timezone);
  await activity(e,u,'login');await session(e,c,u);return c.redirect('/#'+loginReturn(saved.return_page));
 }catch{return c.redirect('/?auth=failed');}
});
app.post('/api/auth/logout',async c=>{
 const token=getCookie(c,'iwill_session');
 if(token)await q(c.env,'DELETE FROM sessions WHERE id=?',await hash(token)).run();
 deleteCookie(c,'iwill_session');return c.json({ok:true});
});
app.get('/api/action',async c=>{
 const token=c.req.query('token')||'';
 const row=await q(c.env,'SELECT t.*,u.clock_offset FROM tokens t JOIN users u ON u.id=t.user_id WHERE t.id=?',await hash(token)).first<any>();
 if(!row||row.used_at||row.expires_at<Date.now()+row.clock_offset)return c.json({error:'link_expired'},410);
 return c.json({purpose:row.purpose});
});
app.post('/api/action',async c=>{
 const {token}=await c.req.json();
 if(typeof token!=='string')return c.json({error:'invalid'},400);
 const row=await q(c.env,'SELECT t.*,u.clock_offset FROM tokens t JOIN users u ON u.id=t.user_id WHERE t.id=?',await hash(token)).first<any>();
 if(!row||row.used_at||row.expires_at<Date.now()+row.clock_offset)return c.json({error:'link_expired'},410);
 const claimed=await q(c.env,'UPDATE tokens SET used_at=? WHERE id=? AND used_at IS NULL',Date.now()+row.clock_offset,await hash(token)).run();
 if(!claimed.meta.changes)return c.json({error:'link_expired'},410);
 if(row.purpose==='recipient')await q(c.env,'UPDATE recipients SET verified_at=? WHERE id=? AND user_id=?',Date.now(),row.recipient_id,row.user_id).run();
 else{
  const u=await q(c.env,'SELECT * FROM users WHERE id=?',row.user_id).first<User>();
  if(u)await activity(c.env,u);
 }
 return c.json({ok:true});
});
app.use('/api/*',async(c,next)=>{
 const token=getCookie(c,'iwill_session');
 const u=token?await q(c.env,'SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=? AND s.expires_at>?',await hash(token),Date.now()).first<User>():null;
 if(!u||!allowedTester(c.env,u.email))return c.json({error:'unauthorized'},401);
 if(c.env.ERASURE_DB&&await c.env.ERASURE_DB.prepare('SELECT user_id FROM erasure_requests WHERE user_id=?').bind(u.id).first())return c.json({error:'account_deletion_pending'},403);
 c.set('user',u);await next();
});
app.get('/api/account/deletion',async c=>{
 const ticket=getCookie(c,'iwill_delete'),token=getCookie(c,'iwill_session');
 const authorized=!!(ticket&&token&&await q(c.env,'SELECT hash FROM account_delete_tickets WHERE hash=? AND user_id=? AND session_hash=? AND expires_at>?',await hash(ticket),c.get('user').id,await hash(token),Date.now()).first());
 return c.json({email:c.get('user').email,authorized});
});
app.post('/api/account/delete',async c=>{
 const u=c.get('user'),b=await c.req.json(),ticket=getCookie(c,'iwill_delete'),token=getCookie(c,'iwill_session');
 if(b.email!==u.email||b.confirmation!=='DELETE'||!ticket||!token)return c.json({error:'reauth_required'},403);
 const digest=await hash(ticket),sessionHash=await hash(token),time=Date.now();
 if(!local(c.env)&&!c.env.ERASURE_DB)return c.json({error:'deletion_unavailable'},503);
 if(!await deleteAccount(c.env.DB,u.id,digest,sessionHash,time,c.env.ERASURE_DB))return c.json({error:'reauth_required'},403);
 deleteCookie(c,'iwill_session');deleteCookie(c,'iwill_delete');return c.json({ok:true});
});
app.get('/api/legal',async c=>c.json(await legalState(c.env,c.get('user').id)));
app.post('/api/legal/accept',async c=>{
 try{return c.json(await acceptLegal(c.env,c.get('user').id,await c.req.json()));}
 catch(error){const code=error instanceof Error?error.message:'';if(!['policy_not_published','invalid_acceptance','policy_not_active'].includes(code))throw error;return c.json({error:code},code==='invalid_acceptance'?400:409);}
});
app.use('/api/*',async(c,next)=>{
 if(needsLegal(c.req.path,c.req.method)){
  const state=await legalState(c.env,c.get('user').id);
  if(state.required)return c.json({error:state.available?'acceptance_required':'policy_not_published'},403);
 }
 await next();
});
app.route('/api/private/owner',privateOwner);
app.route('/api/private/owner/vault',ownerVault);
app.get('/api/state',async c=>{
 const e=c.env,u=c.get('user');
 const [draft,versions,settings,recipients,deliveries,events]=await Promise.all([
  q(e,'SELECT * FROM drafts WHERE user_id=?',u.id).first<any>(),
  q(e,'SELECT * FROM versions WHERE user_id=? ORDER BY rowid DESC',u.id).all<any>(),
  loadSettings(e,u.id),
  q(e,'SELECT * FROM recipients WHERE user_id=?',u.id).all(),
  q(e,'SELECT * FROM deliveries WHERE user_id=? ORDER BY created_at DESC LIMIT 100',u.id).all<any>(),
  q(e,'SELECT * FROM events WHERE user_id=? ORDER BY created_at DESC LIMIT 20',u.id).all()
 ]);
 return c.json({legal:await legalState(e,u.id),user:u,now:now(u),draft:draft?{...draft,content:await decrypt(draft.content,e.ENCRYPTION_KEY)}:null,
  versions:await Promise.all(versions.results.map(async v=>({...v,content:await decrypt(v.content,e.ENCRYPTION_KEY)}))),
  settings,recipients:recipients.results,events:events.results,
  deliveries:await Promise.all(deliveries.results.map(async m=>({...m,...JSON.parse(await decrypt(m.content,e.ENCRYPTION_KEY)),content:undefined})))});
});
app.put('/api/draft',async c=>{
 const {content,title=''}=await c.req.json(),u=c.get('user');
 if(typeof content!=='string'||content.length>30000||typeof title!=='string'||title.length>80)return c.json({error:'invalid_content'},400);
 await q(c.env,'INSERT INTO drafts (user_id,content,updated_at,title) VALUES (?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET content=excluded.content,updated_at=excluded.updated_at,title=excluded.title',u.id,await encrypt(content,c.env.ENCRYPTION_KEY),now(u),title).run();
 await activity(c.env,u,'edited');return c.json({ok:true});
});
app.post('/api/versions',async c=>{
 const {content,label}=await c.req.json(),u=c.get('user');
 if(typeof content!=='string'||!content.trim()||content.length>30000||typeof label!=='string'||label.length>80)return c.json({error:'invalid_content'},400);
 const vid=id(),timestamp=now(u);
 const settings=await q(c.env,'SELECT timezone FROM settings WHERE user_id=?',u.id).first<{timezone:string}>();
 const title=savedTitle(label,timestamp,settings?.timezone||DEFAULT_TIMEZONE,u.locale);
 await q(c.env,'INSERT INTO versions VALUES (?,?,?,?,?)',vid,u.id,await encrypt(content,c.env.ENCRYPTION_KEY),title,timestamp).run();
 await activity(c.env,u,'version');return c.json({id:vid,label:title});
});
app.put('/api/settings',async c=>{
 const v=await c.req.json(),u=c.get('user'),e=c.env;
 if(!validateSettings(v)||typeof v.armed!=='boolean')return c.json({error:'invalid_settings'},400);
 const mode=v.version_mode??'fixed';
 if(!['fixed','latest'].includes(mode))return c.json({error:'invalid_settings'},400);
 if(v.version_id&&!await q(e,'SELECT id FROM versions WHERE id=? AND user_id=?',v.version_id,u.id).first())return c.json({error:'invalid_version'},400);
 const versionId=mode==='latest'?null:v.version_id||null;
 if(v.armed){
  const verified=await q(e,'SELECT id FROM recipients WHERE user_id=? AND verified_at IS NOT NULL',u.id).first();
  const version=await sharingVersion(e,u.id,{version_mode:mode,version_id:versionId});
  if(!version||!verified)return c.json({error:'needs_recipient_and_version'},400);
 }
 const old=await loadSettings(e,u.id);
 const timezone=v.timezone??old.timezone;
 if(!validTimezone(timezone))return c.json({error:'invalid_settings'},400);
 const rm=v.reflection_months??0,cm=v.checkin_months??0;
 const sameR=old.timezone===timezone&&old.reflection_days===v.reflection_days&&old.reflection_months===rm;
 const sameC=old.timezone===timezone&&old.checkin_days===v.checkin_days&&old.checkin_months===cm;
 const ra=sameR?old.reflection_anchor:now(u),ca=sameC?old.checkin_anchor:now(u);
 await q(e,`UPDATE settings SET reflection_days=?,checkin_days=?,inactivity_days=?,grace_days=?,armed=?,version_id=?,version_mode=?,next_reflection_at=?,next_checkin_at=?,reflection_months=?,checkin_months=?,reflection_anchor=?,checkin_anchor=?,timezone=?,warning_at=NULL,last_reminder_at=NULL,released_at=NULL WHERE user_id=?`,
 v.reflection_days,v.checkin_days,v.inactivity_days,v.grace_days,v.armed?1:0,versionId,mode,
 sameR?old.next_reflection_at:rm?calendarDate(ra,rm,timezone):ra+v.reflection_days*DAY,
 sameC?old.next_checkin_at:cm?calendarDate(ca,cm,timezone):ca+v.checkin_days*DAY,rm,cm,ra,ca,timezone,u.id).run();
 await activity(e,u,'settings');return c.json({ok:true});
});
app.put('/api/locale',async c=>{
 const {locale}=await c.req.json();if(!['en','ko'].includes(locale))return c.json({error:'invalid'},400);
 await q(c.env,'UPDATE users SET locale=? WHERE id=?',locale,c.get('user').id).run();return c.json({ok:true});
});
app.post('/api/checkin',async c=>{await activity(c.env,c.get('user'));return c.json({ok:true});});
app.post('/api/recipients',async c=>{
 const {name,email}=await c.req.json(),e=c.env,u=c.get('user');
 if(typeof name!=='string'||!name.trim()||name.length>80||typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return c.json({error:'invalid_recipient'},400);
 const count=await q(e,'SELECT COUNT(*) AS n FROM recipients WHERE user_id=?',u.id).first<{n:number}>();
 if(count&&count.n>=10)return c.json({error:'recipient_limit'},400);
 const rid=id();
 await q(e,'INSERT INTO recipients (id,user_id,name,email) VALUES (?,?,?,?)',rid,u.id,name.trim(),email).run();
 await e.DB.batch(await previewStatements(e,u,'invitation',email,u.locale==='ko'?'iwill 수신인으로 초대되었습니다.':'Invitation to receive a will through iwill.',u.locale==='ko'?`${u.name}님이 글을 전달받을 사람으로 초대했습니다.\n\niwill은 전하고 싶은 말과 기억을 글로 남기고, 정해둔 조건에 따라 소중한 사람에게 전달하는 서비스입니다.\n\n수신에 동의하면 나중에 ${u.name}님이 남긴 글을 받을 수 있습니다. 동의하더라도 지금 글이 공개되지는 않습니다. 원하지 않거나 모르는 사람이 보낸 초대라면 동의하지 않으셔도 됩니다.`:`${u.name} has invited you to receive their writing.\n\niwill helps people preserve words and memories, and share them with loved ones when their chosen conditions are met.\n\nIf you accept, you may receive writing from ${u.name} in the future. Accepting does not reveal their writing now. If you do not wish to receive it or do not recognize the sender, you do not need to accept.`,{purpose:'recipient',recipientId:rid}));
 return c.json({ok:true});
});
app.delete('/api/recipients/:id',async c=>{
 const e=c.env,u=c.get('user'),rid=c.req.param('id');
 await e.DB.batch([q(e,'DELETE FROM tokens WHERE recipient_id=? AND user_id=?',rid,u.id),q(e,'DELETE FROM recipients WHERE id=? AND user_id=?',rid,u.id)]);
 await q(e,'UPDATE settings SET armed=0 WHERE user_id=? AND NOT EXISTS (SELECT 1 FROM recipients WHERE user_id=? AND verified_at IS NOT NULL)',u.id,u.id).run();
 return c.json({ok:true});
});
app.post('/api/dev/run',async c=>{
 if(!local(c.env))return c.json({error:'disabled'},403);
 const {days=0}=await c.req.json();
 if(!Number.isInteger(days)||days<0||days>365)return c.json({error:'invalid'},400);
 const u=c.get('user');
 await q(c.env,'UPDATE users SET clock_offset=clock_offset+? WHERE id=?',days*DAY,u.id).run();
 u.clock_offset+=days*DAY;await scheduler(c.env,u);return c.json({ok:true});
});
app.post('/api/dev/sample',async c=>{
 if(!local(c.env))return c.json({error:'disabled'},403);
 const u=c.get('user');
 await loadSettings(c.env,u.id);
 await q(c.env,'UPDATE settings SET next_reflection_at=?,next_checkin_at=? WHERE user_id=?',now(u),now(u),u.id).run();
 await scheduler(c.env,u);return c.json({ok:true});
});
app.post('/api/dev/reset-clock',async c=>{
 if(!local(c.env))return c.json({error:'disabled'},403);
 const u=c.get('user'),n=Date.now();
 const s=await loadSettings(c.env,u.id);
 await c.env.DB.batch([
  q(c.env,'UPDATE users SET clock_offset=0,last_activity_at=? WHERE id=?',n,u.id),
  q(c.env,'UPDATE settings SET armed=0,warning_at=NULL,last_reminder_at=NULL,released_at=NULL,next_reflection_at=?,next_checkin_at=?,reflection_anchor=?,checkin_anchor=? WHERE user_id=?',s.reflection_months?calendarDate(n,s.reflection_months,s.timezone):n+s.reflection_days*DAY,s.checkin_months?calendarDate(n,s.checkin_months,s.timezone):n+s.checkin_days*DAY,n,n,u.id),
  q(c.env,'DELETE FROM tokens WHERE user_id=? AND purpose=?',u.id,'checkin'),
  q(c.env,'DELETE FROM private_jobs WHERE user_id=?',u.id)
 ]);
 return c.json({ok:true});
});
app.post('/api/dev/reset-test',async c=>{
 if(!local(c.env)||c.get('user').id!=='local-test')return c.json({error:'disabled'},403);
 await q(c.env,'DELETE FROM users WHERE id=?','local-test').run();
 deleteCookie(c,'iwill_session');return c.json({ok:true});
});
app.onError((err,c)=>{console.error('Request failed',c.req.method,c.req.path);return c.json({error:'server_error'},500);});
app.notFound(c=>c.json({error:'not_found'},404));
export default {async fetch(request:Request,e:Env,ctx:ExecutionContext){
 const moved=canonicalResponse(request,e.APP_ORIGIN);if(moved)return moved;
 if(new URL(request.url).pathname.startsWith('/api/'))return app.fetch(request,e,ctx);
 return e.ASSETS.fetch(request);
}, async scheduled(_event:ScheduledEvent,e:Env){
 if(e.RESTORE_MODE==='true')return;
 // Fail closed: never send from a restored DB if the independent deletion ledger is unavailable.
 if(!local(e)){if(!e.ERASURE_DB){console.error('Erasure ledger unavailable');return;}await applyErasures(e.DB,e.ERASURE_DB);await e.ERASURE_DB.prepare('DELETE FROM erasure_requests WHERE requested_at<?').bind(Date.now()-ERASURE_RETENTION_MS).run();}
 try{await expireHistory(e);}catch{console.error('Retention cleanup failed');}
 let after='';
 for(;;){
  const users=await q(e,'SELECT * FROM users WHERE id>? ORDER BY id LIMIT 100',after).all<User>();
  for(const u of users.results){try{if(local(e))await scheduler(e,u);else if(allowedTester(e,u.email)&&e.MAIL_SEND_ENABLED==='true')await privateTick(e,u);}catch{console.error('Scheduled notification processing failed');}}
  if(users.results.length<100)break;after=users.results[users.results.length-1].id;
 }
}};
