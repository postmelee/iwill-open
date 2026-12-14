import {signupRegionExcluded} from '../shared/availability';
import {legalConfig} from './legal';
import {validAcceptance,LEGAL_VERSION} from '../shared/legal';
import {normalizeAddress,reserveMail,mailSuppressed} from './mail-safety';
import {enableReflection,recurringNoticeTick,reminderPreferences,saveReminderPreferences,previewReminder} from './reminders';
import {testToolsEnabled} from './test-tools';
import {mailDiagnostic} from './mail-diagnostic';
import {Hono} from 'hono';
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import {hash,randomToken,encrypt} from './crypto';
import {DAY} from './domain';
import {sendResendNotice,type ResendEnv} from './resend';
import {mailAllowed,mailInsert,dispatchMail,livePrivateTick} from './private-mail';
import {passkeyLabel} from './passkey-label';
type Env=ResendEnv&{LEGAL_ENFORCEMENT?:string;DB:D1Database;APP_ORIGIN:string;ENCRYPTION_KEY:string;APP_ENV?:string;MAIL_DIAGNOSTICS?:string;TEST_TOOLS_ENABLED?:string};
type User={id:string;last_activity_at:number;clock_offset:number};
type Context={Bindings:Env;Variables:{user:User}};
const q=(e:Env,s:string,...a:unknown[])=>e.DB.prepare(s).bind(...a);
const uid=()=>crypto.randomUUID();
async function notice(e:Env,userId:string,recipient:string,kind:string,subject:string,body:string,actionUrl:string|null=null){
 const content=await encrypt(JSON.stringify({body,actionUrl}),e.ENCRYPTION_KEY);
 await q(e,'INSERT INTO deliveries (id,user_id,kind,recipient,subject,content,created_at) VALUES (?,?,?,?,?,?,?)',uid(),userId,kind,recipient,subject,content,Date.now()).run();
}

const rp=(e:Env)=>new URL(e.APP_ORIGIN).hostname;
const b64=(a:Uint8Array)=>btoa(String.fromCharCode(...a));
const un64=(s:string)=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const valid64=(s:unknown,max:number)=>typeof s==='string'&&s.length>0&&s.length<=max&&/^[A-Za-z0-9+/]+={0,2}$/.test(s);
const box=(b:any,max:number)=>b&&valid64(b.iv,16)&&b.iv.length===16&&valid64(b.data,max);
async function challenge(e:Env,rid:string,purpose:string,value:string){const id=uid();await q(e,'DELETE FROM private_challenges WHERE expires_at<?',Date.now()).run();await q(e,'INSERT INTO private_challenges VALUES (?,?,?,?,?)',id,rid,purpose,value,Date.now()+300000).run();return id;}
async function consume(e:Env,id:string,rid:string,purpose:string){const row=await q(e,'DELETE FROM private_challenges WHERE id=? AND recipient_id=? AND purpose=? AND expires_at>? RETURNING challenge',id,rid,purpose,Date.now()).first<{challenge:string}>();if(!row)throw new Error('challenge_expired');return row.challenge;}
async function invitation(e:Env,rid:string,token:string){const row=await q(e,'SELECT * FROM private_recipients WHERE id=? AND invite_hash=? AND expires_at>? AND credential IS NULL',rid,await hash(token),Date.now()).first<any>();return row&&!await mailSuppressed(e,row.email,'invitation')?row:null;}
export const privatePublic=new Hono<Context>();
// Existing recipients can still authenticate/open; only new enrollment is restricted.
privatePublic.use('/register/*',async(c,next)=>{
 if(signupRegionExcluded(c.req.raw.cf?.country))return c.json({error:'region_unavailable'},403);
 await next();
});
privatePublic.post('/register/options',async c=>{
 const {rid,token,acceptance}=await c.req.json();const policy=legalConfig(c.env);if(policy.enabled&&(!policy.available||!validAcceptance(acceptance)))return c.json({error:'acceptance_required'},403);const recipient=typeof token==='string'?await invitation(c.env,rid,token):null;
 if(!recipient)return c.json({error:'invitation_expired'},403);
 const options=await generateRegistrationOptions({rpName:'iwill',rpID:rp(c.env),...passkeyLabel(recipient.email,recipient.name,'recipient'),userID:new TextEncoder().encode(rid),attestationType:'none',authenticatorSelection:{residentKey:'required',userVerification:'required'}});
 return c.json({options,id:await challenge(c.env,rid,'register',options.challenge)});
});
privatePublic.post('/register/verify',async c=>{
 try{const {rid,token,id,response,publicKey,vault,acceptance}=await c.req.json();const policy=legalConfig(c.env);if(policy.enabled&&(!policy.available||!validAcceptance(acceptance)))return c.json({error:'acceptance_required'},403);
 if(response?.clientExtensionResults?.prf)return c.json({error:'invalid_key'},400);
 if(typeof token!=='string'||!await invitation(c.env,rid,token))return c.json({error:'invitation_expired'},403);
 if(!box(vault,6000)||!valid64(vault.salt,44)||vault.salt.length!==44||publicKey?.kty!=='RSA'||publicKey.d||publicKey.e!=='AQAB'||typeof publicKey.n!=='string'||publicKey.n.length!==342)return c.json({error:'invalid_key'},400);
 await crypto.subtle.importKey('jwk',publicKey,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
 const result=await verifyRegistrationResponse({response,expectedChallenge:await consume(c.env,id,rid,'register'),expectedOrigin:c.env.APP_ORIGIN,expectedRPID:rp(c.env),requireUserVerification:true});
 if(!result.verified||!result.registrationInfo)throw new Error('invalid_registration');
 const credential=result.registrationInfo.credential;
 const credentialJSON=JSON.stringify({...credential,publicKey:b64(credential.publicKey)});
 const changes=[q(c.env,'UPDATE private_recipients SET credential=?,public_key=?,vault=?,verified_at=?,invite_hash=? WHERE id=? AND credential IS NULL',credentialJSON,JSON.stringify(publicKey),JSON.stringify(vault),Date.now(),'',rid)];
 if(policy.enabled)changes.push(q(c.env,"INSERT OR IGNORE INTO recipient_legal_acceptances SELECT ?,?,?,?,?,1,1,1 WHERE EXISTS (SELECT 1 FROM private_recipients WHERE id=? AND credential=?)",rid,LEGAL_VERSION,policy.preview?'preview':'published',Date.now(),acceptance.locale,rid,credentialJSON));
 const saved=(await c.env.DB.batch(changes))[0];
 if(!saved.meta.changes)throw new Error('already_registered');return c.json({ok:true});
 }catch{return c.json({error:'registration_failed'},400);}
});
privatePublic.post('/open/options',async c=>{
 const {rid}=await c.req.json();const r=await q(c.env,'SELECT credential FROM private_recipients WHERE id=?',rid).first<any>();
 if(!r?.credential)return c.json({error:'unavailable'},404);
 const credential=JSON.parse(r.credential);const options=await generateAuthenticationOptions({rpID:rp(c.env),allowCredentials:[{id:credential.id,transports:credential.transports}],userVerification:'required'});
 // Salt is public. No private-key vault, ciphertext or key envelope is exposed here.
 const row=await q(c.env,'SELECT vault FROM private_recipients WHERE id=?',rid).first<any>();
 return c.json({options,salt:JSON.parse(row.vault).salt,id:await challenge(c.env,rid,'open',options.challenge)});
});
privatePublic.post('/open/verify',async c=>{
 try{const {rid,id,response}=await c.req.json();if(response?.clientExtensionResults?.prf)throw new Error('invalid_passkey');const r=await q(c.env,'SELECT * FROM private_recipients WHERE id=?',rid).first<any>();if(!r?.credential)throw new Error('unavailable');
 const credential=JSON.parse(r.credential);
 const result=await verifyAuthenticationResponse({response,expectedChallenge:await consume(c.env,id,rid,'open'),expectedOrigin:c.env.APP_ORIGIN,expectedRPID:rp(c.env),credential:{...credential,publicKey:un64(credential.publicKey)},requireUserVerification:true});
 if(!result.verified)throw new Error('invalid_auth');
 const updated=await q(c.env,'UPDATE private_recipients SET credential=? WHERE id=? AND credential=?',JSON.stringify({...credential,counter:result.authenticationInfo.newCounter}),rid,r.credential).run();if(!updated.meta.changes)throw new Error('retry');
 const job=await q(c.env,'SELECT * FROM private_jobs WHERE user_id=? AND released_at IS NOT NULL',r.user_id).first<any>();
 if(!job)return c.json({error:'not_released'},403);
 const envelope=JSON.parse(job.envelopes)[rid];if(!envelope)return c.json({error:'not_released'},403);
 return c.json({vault:JSON.parse(r.vault),envelope,payload:JSON.parse(job.payload)});
 }catch{return c.json({error:'authentication_failed'},403);}
});
export const privateOwner=new Hono<Context>();
privateOwner.get('/state',async c=>{const user=c.get('user');const rs=await q(c.env,'SELECT id,name,email,public_key,verified_at FROM private_recipients WHERE user_id=?',user.id).all();const job=await q(c.env,'SELECT id,inactivity_days,grace_days,activity_at,warning_at,reminder_at,released_at,version_mode,source_id,source_created_at,envelopes FROM private_jobs WHERE user_id=?',user.id).first<any>();const mails=await q(c.env,'SELECT kind,status,delivery_status,error,created_at FROM private_mail_status WHERE user_id=? AND created_at>0 ORDER BY created_at DESC LIMIT 10',user.id).all();return c.json({emailPreferences:await reminderPreferences(c.env,user.id),recipients:rs.results,job:job?{...job,envelopes:undefined,shared_recipient_ids:Object.keys(JSON.parse(job.envelopes))}:null,lastActivityAt:user.last_activity_at,now:Date.now()+user.clock_offset,mails:mails.results,mailDiagnostics:testToolsEnabled(c.env)&&c.env.MAIL_DIAGNOSTICS==='true',mailLive:c.env.MAIL_SEND_ENABLED==='true',testMode:testToolsEnabled(c.env),mailTest:testToolsEnabled(c.env)&&c.env.MAIL_SEND_ENABLED==='true'&&!!c.env.RESEND_API_KEY});});
// Explicit test only: never accepts a custom recipient, body, key or URL.
privateOwner.post('/test/mail',async c=>{
 if(!testToolsEnabled(c.env)||c.env.MAIL_SEND_ENABLED!=='true')return c.json({error:'disabled'},403);
 const user=c.get('user');const owner=await q(c.env,'SELECT email,locale FROM users WHERE id=?',user.id).first<any>();
 const input=await c.req.json();if(input.target!=='self'&&input.target!=='routing')return c.json({error:'invalid'},400);
 const recipient=input.target==='routing'?'hello@iwill.email':owner.email;
 // Repeated clicks within an hour reuse the same provider idempotency key.
 const eventId=`test-${user.id}-${input.target}-${Math.floor(Date.now()/3600000)}`;
 try{if(await mailSuppressed(c.env,recipient,'test'))return c.json({error:'mail_suppressed'},400);await reserveMail(c.env,user.id,recipient,eventId,'interactive');return c.json(await sendResendNotice(c.env,{kind:'test',locale:owner.locale==='ko'?'ko':'en',recipient},eventId));}
 catch{return c.json({error:'mail_test_failed'},502);}
});
privateOwner.post('/test/bounce',async c=>{
 if(!testToolsEnabled(c.env)||c.env.MAIL_DIAGNOSTICS!=='true')return c.json({error:'disabled'},403);
 const {action}=await c.req.json();
 try{return c.json(await mailDiagnostic(c.env,c.get('user').id,action));}catch{return c.json({error:'diagnostic_failed'},400);}
});
privateOwner.post('/reminders/preview',async c=>{
 const {kind}=await c.req.json();
 try{return c.json(await previewReminder(c.env,c.get('user').id,kind));}
 catch(error){const code=error instanceof Error?error.message:'';if(!['invalid_reminder_kind','mail_not_connected','recipient_not_allowlisted'].includes(code))throw error;return c.json({error:code},400);}
});
privateOwner.get('/reminders',async c=>c.json(await reminderPreferences(c.env,c.get('user').id)));
privateOwner.post('/reminders/reflection',async c=>{
 const u=c.get('user');
 try{return c.json(await enableReflection(c.env,u.id,await c.req.json(),Date.now()+u.clock_offset));}
 catch(error){
  if(error instanceof Error&&error.message==='reminder_settings_changed')return c.json({error:error.message},409);
  return c.json({error:'reflection_not_enabled'},400);
 }
});
privateOwner.post('/reminders',async c=>{
 const u=c.get('user');
 try{await saveReminderPreferences(c.env,u.id,await c.req.json(),Date.now()+u.clock_offset);return c.json(await reminderPreferences(c.env,u.id));}
 catch(error){const code=error instanceof Error?error.message:'';const known=['invalid_reminder_settings','recipient_not_allowlisted','mail_not_connected','reminder_settings_changed','mail_suppressed'];if(!known.includes(code))throw error;return c.json({error:code},code==='reminder_settings_changed'?409:400);}
});
privateOwner.post('/invite',async c=>{const input=await c.req.json();const email=typeof input.email==='string'?normalizeAddress(input.email):input.email;const name=input.name??'';if(typeof name!=='string'||name.length>80)return c.json({error:'invalid_name'},400);const user=c.get('user');if(typeof email!=='string'||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return c.json({error:'invalid_email'},400);
 const count=await q(c.env,'SELECT COUNT(*) n FROM private_recipients WHERE user_id=?',user.id).first<{n:number}>();if(count!.n>=10)return c.json({error:'recipient_limit'},400);
 if(c.env.MAIL_SEND_ENABLED==='true'&&!mailAllowed(c.env,email))return c.json({error:'recipient_not_allowlisted'},400);
 if(await mailSuppressed(c.env,email,'invitation'))return c.json({error:'invitation_unavailable'},400);
 const reservation=uid();
 try{await reserveMail(c.env,user.id,email,`invite-request-${reservation}`,'invite');}
 catch(error){if((error as Error).message!=='invitation_rate_limited')throw error;c.header('Retry-After','86400');return c.json({error:'invitation_rate_limited'},429);}
 const id=reservation,token=randomToken();const owner=await q(c.env,'SELECT locale FROM users WHERE id=?',user.id).first<any>();
 const statements=[q(c.env,'INSERT INTO private_recipients (id,user_id,email,invite_hash,expires_at,name) VALUES (?,?,?,?,?,?)',id,user.id,email,await hash(token),Date.now()+30*DAY,name.trim())];
 if(c.env.MAIL_SEND_ENABLED==='true')statements.push(await mailInsert(c.env,user.id,{kind:'invitation',locale:owner.locale==='ko'?'ko':'en',recipient:email,recipientId:id,invitationToken:token},`invite-${id}`));
 await c.env.DB.batch(statements);
 const url=`${c.env.APP_ORIGIN}/#private-receive/${id}/${token}`;
 if(c.env.MAIL_SEND_ENABLED==='true'){await dispatchMail(c.env,user.id);return c.json({url});}
 await notice(c.env,user.id,email,'invitation',owner.locale==='ko'?'iwill 비공개 수신인 초대':'iwill private recipient invitation',owner.locale==='ko'?'iwill은 전하고 싶은 말을 남기는 서비스입니다. 동의 후 패스키를 등록하면 전달 조건이 충족된 뒤 글을 열 수 있습니다. 지금은 글이 공개되지 않습니다. 로컬 시범으로 실제 이메일은 발송되지 않습니다.':'iwill helps people preserve words they want to share. Accept and register a passkey to open the writing after sharing conditions are met. Nothing is revealed now. This local pilot does not send real emails.',url);
 return c.json({url});});
privateOwner.post('/arm',async c=>{
 const {payload,envelopes,inactivityDays,graceDays,versionMode='fixed',sourceId=null,sourceCreatedAt=null,autoJobId}=await c.req.json();const user=c.get('user');
 if(!box(payload,130000)||!envelopes||typeof envelopes!=='object'||!Number.isInteger(inactivityDays)||inactivityDays<30||inactivityDays>365||!Number.isInteger(graceDays)||graceDays<3||graceDays>30)return c.json({error:'invalid_settings'},400);
 if(!['fixed','latest'].includes(versionMode)||(sourceId!==null&&(typeof sourceId!=='string'||!sourceId||sourceId.length>200))||(sourceCreatedAt!==null&&(!Number.isSafeInteger(sourceCreatedAt)||sourceCreatedAt<0))||(versionMode==='latest'&&(!sourceId||sourceCreatedAt===null)))return c.json({error:'invalid_settings'},400);
 if(await q(c.env,"SELECT user_id FROM owner_vaults WHERE user_id=? AND EXISTS (SELECT 1 FROM json_each(deleted_sources) WHERE ? IS NULL OR value=?)",user.id,sourceId,sourceId).first())return c.json({error:'will_deleted'},409);
 const rs=await q(c.env,'SELECT id FROM private_recipients WHERE user_id=? AND verified_at IS NOT NULL',user.id).all<{id:string}>();
 const ids=Object.keys(envelopes);if(!ids.length||ids.length>10||ids.some(id=>!rs.results.some(r=>r.id===id)||!valid64(envelopes[id],344)||envelopes[id].length!==344))return c.json({error:'recipient_not_ready'},400);
 if(c.env.MAIL_SEND_ENABLED==='true'){
 const owner=await q(c.env,'SELECT email FROM users WHERE id=?',user.id).first<any>();
 const recipients=await q(c.env,'SELECT id,email FROM private_recipients WHERE user_id=?',user.id).all<any>();
 if(await mailSuppressed(c.env,owner.email,'warning')||(await Promise.all(recipients.results.filter(r=>ids.includes(r.id)).map(r=>mailSuppressed(c.env,r.email,'release')))).some(Boolean))return c.json({error:'mail_suppressed'},400);
 if(!mailAllowed(c.env,owner.email)||recipients.results.some(r=>ids.includes(r.id)&&!mailAllowed(c.env,r.email)))return c.json({error:'recipient_not_allowlisted'},400);
 }
 if(autoJobId!==undefined){
  if(typeof autoJobId!=='string'||versionMode!=='latest')return c.json({error:'invalid_settings'},400);
  const existing=await q(c.env,'SELECT * FROM private_jobs WHERE user_id=? AND id=?',user.id,autoJobId).first<any>();
  if(!existing||existing.version_mode!=='latest'||existing.released_at||JSON.stringify(Object.keys(JSON.parse(existing.envelopes)).sort())!==JSON.stringify(ids.sort()))return c.json({error:'sharing_changed'},409);
  const result=await q(c.env,`UPDATE private_jobs SET payload=?,envelopes=?,source_id=?,source_created_at=? WHERE NOT EXISTS (SELECT 1 FROM owner_vaults v,json_each(v.deleted_sources) d WHERE v.user_id=private_jobs.user_id AND d.value=?) AND user_id=? AND id=? AND version_mode='latest' AND released_at IS NULL AND envelopes=? AND (source_created_at IS NULL OR source_created_at<? OR (source_created_at=? AND source_id<?))`,JSON.stringify(payload),JSON.stringify(envelopes),sourceId,sourceCreatedAt,sourceId,user.id,autoJobId,existing.envelopes,sourceCreatedAt,sourceCreatedAt,sourceId).run();
  return c.json({ok:true,jobId:autoJobId,updated:result.meta.changes>0});
 }
 const time=Date.now()+user.clock_offset,jobId=uid();
 const armed=await c.env.DB.batch([q(c.env,`INSERT INTO private_jobs (user_id,id,payload,envelopes,inactivity_days,grace_days,activity_at,mail_enabled,version_mode,source_id,source_created_at) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM owner_vaults v,json_each(v.deleted_sources) d WHERE v.user_id=? AND (? IS NULL OR d.value=?)) ON CONFLICT(user_id) DO UPDATE SET id=excluded.id,payload=excluded.payload,envelopes=excluded.envelopes,inactivity_days=excluded.inactivity_days,grace_days=excluded.grace_days,activity_at=excluded.activity_at,mail_enabled=excluded.mail_enabled,version_mode=excluded.version_mode,source_id=excluded.source_id,source_created_at=excluded.source_created_at,warning_at=NULL,reminder_at=NULL,released_at=NULL`,user.id,jobId,JSON.stringify(payload),JSON.stringify(envelopes),inactivityDays,graceDays,time,c.env.MAIL_SEND_ENABLED==='true'?1:0,versionMode,sourceId,sourceCreatedAt,user.id,sourceId,sourceId),q(c.env,'UPDATE users SET last_activity_at=? WHERE id=? AND EXISTS (SELECT 1 FROM private_jobs WHERE user_id=? AND id=?)',time,user.id,user.id,jobId)]);
 if(!armed[0].meta.changes)return c.json({error:'will_deleted'},409);
 return c.json({ok:true,jobId});
});
privateOwner.post('/remove',async c=>{const {rid}=await c.req.json();const user=c.get('user');await c.env.DB.batch([q(c.env,'DELETE FROM private_jobs WHERE user_id=?',user.id),q(c.env,'DELETE FROM private_recipients WHERE id=? AND user_id=?',rid,user.id)]);return c.json({ok:true});});
privateOwner.post('/off',async c=>{await q(c.env,'DELETE FROM private_jobs WHERE user_id=?',c.get('user').id).run();return c.json({ok:true});});
// Only allowlisted, signed-in staging owners can simulate their own timeline.
privateOwner.post('/test/advance',async c=>{
 if(!testToolsEnabled(c.env))return c.json({error:'disabled'},403);
 const {days}=await c.req.json();if(!Number.isInteger(days)||days<0||days>365)return c.json({error:'invalid'},400);
 const u=c.get('user');await q(c.env,'UPDATE users SET clock_offset=clock_offset+? WHERE id=?',days*DAY,u.id).run();
 const fresh=await q(c.env,'SELECT * FROM users WHERE id=?',u.id).first<User>();if(fresh)await privateTick(c.env,fresh);
 return c.json({ok:true});
});
privateOwner.post('/test/reset',async c=>{
 if(!testToolsEnabled(c.env))return c.json({error:'disabled'},403);
 const u=c.get('user');await c.env.DB.batch([q(c.env,'DELETE FROM private_jobs WHERE user_id=?',u.id),q(c.env,'UPDATE users SET clock_offset=0,last_activity_at=? WHERE id=?',Date.now(),u.id)]);
 return c.json({ok:true});
});
// No live mail transport. Preview and phase changes commit together.
export async function privateTick(e:Env,u:User){
 const live=await q(e,'SELECT mail_enabled FROM private_jobs WHERE user_id=?',u.id).first<any>();
 if(e.MAIL_SEND_ENABLED==='true'){await recurringNoticeTick(e,u);if(live?.mail_enabled)await livePrivateTick(e,u);else await dispatchMail(e,u.id);return;}
 const j=await q(e,'SELECT * FROM private_jobs WHERE user_id=? AND released_at IS NULL',u.id).first<any>();if(!j)return;
 const n=Date.now()+u.clock_offset;
 if(j.activity_at!==u.last_activity_at){await q(e,'UPDATE private_jobs SET activity_at=?,warning_at=NULL,reminder_at=NULL WHERE id=? AND released_at IS NULL',u.last_activity_at,j.id).run();return;}
 if(n<j.activity_at+j.inactivity_days*DAY)return;
 const guard='id=? AND released_at IS NULL AND warning_at IS ? AND reminder_at IS ? AND EXISTS (SELECT 1 FROM users WHERE id=? AND last_activity_at=?)';
 const args=[j.id,j.warning_at,j.reminder_at,u.id,j.activity_at];
 const owner=await q(e,'SELECT email,locale FROM users WHERE id=?',u.id).first<any>();const ko=owner.locale==='ko';
 const insert=async(recipient:string,kind:string,subject:string,body:string,actionUrl:string|null=null)=>q(e,`INSERT INTO deliveries (id,user_id,kind,recipient,subject,content,created_at) SELECT ?,?,?,?,?,?,? FROM private_jobs WHERE ${guard}`,uid(),u.id,kind,recipient,subject,await encrypt(JSON.stringify({body,actionUrl}),e.ENCRYPTION_KEY),n,...args);
 if(!j.warning_at){await e.DB.batch([await insert(owner.email,'warning',ko?'비공개 전달 예고':'Private sharing notice',ko?'활동이 확인되지 않아 유예기간이 시작되었습니다. 앱에서 안부를 확인하면 대기가 취소됩니다.':'Your grace period has started. Check in using the app to cancel pending sharing.'),q(e,`UPDATE private_jobs SET warning_at=? WHERE ${guard}`,n,...args)]);return;}
 if(!j.reminder_at){if(n>=j.warning_at+Math.floor(j.grace_days/2)*DAY)await e.DB.batch([await insert(owner.email,'reminder',ko?'비공개 전달 전 추가 확인':'Final private sharing check-in',ko?'앱에서 안부를 확인하면 전달 대기가 취소됩니다.':'Check in using the app to cancel pending sharing.'),q(e,`UPDATE private_jobs SET reminder_at=? WHERE ${guard}`,n,...args)]);return;}
 if(n>=j.warning_at+j.grace_days*DAY&&n>=j.reminder_at+DAY){const recipients=await q(e,'SELECT id,email FROM private_recipients WHERE user_id=? AND verified_at IS NOT NULL',u.id).all<any>();const statements=[];for(const r of recipients.results)if(JSON.parse(j.envelopes)[r.id])statements.push(await insert(r.email,'release',ko?'비공개 글이 도착했습니다':'Private writing is ready',ko?'등록한 패스키로 글을 열 수 있습니다. 이메일에는 글의 내용이 포함되지 않습니다.':'Open the writing with your registered passkey. This email contains no writing.',`${e.APP_ORIGIN}/#private-receive/${r.id}`));statements.push(q(e,`UPDATE private_jobs SET released_at=? WHERE ${guard}`,n,...args));await e.DB.batch(statements);}
}
