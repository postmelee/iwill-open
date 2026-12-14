import {testOwnerVault} from './owner-vault-api.mjs';
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,createHash,sign} from 'node:crypto';
import {isoCBOR} from '@simplewebauthn/server/helpers';
const base=process.env.TEST_BASE||'http://127.0.0.1:5173';let cookie='';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname),'Private API tests may run only on loopback');
const staging=process.env.TEST_STAGING==='true';
async function req(path,body,expected=200){const r=await fetch(base+'/api'+path,{method:body===undefined?'GET':'POST',headers:{Origin:base,Cookie:cookie,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});if(r.headers.get('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];const j=await r.json();assert.equal(r.status,expected,path+JSON.stringify(j));return j;}
const sha=b=>createHash('sha256').update(b).digest(),enc=b=>Buffer.from(b).toString('base64url');
async function acceptPolicy(){
 if(process.env.TEST_LEGAL!=='true')return;
 const policy=await req('/legal');
 const body={version:policy.version,adult:true,terms:true,privacyRead:true,locale:'ko'};
 if(policy.required){
  await req('/private/owner/invite',{email:'blocked@test.invalid'},403);
  await req('/private/owner/vault/write',{},403);
  await req('/checkin',{}); // must remain usable before acceptance
  await req('/legal/accept',{...body,adult:false},400);
  await req('/legal/accept',{...body,version:'stale'},400);
 }
 await req('/legal/accept',body);const accepted=await req('/legal');assert.equal(accepted.required,false);assert.ok(accepted.acceptedAt);
}
await req('/auth/demo',{profile:'test'});await acceptPolicy();await req('/dev/reset-test',{});await req('/auth/demo',{profile:'test'});await acceptPolicy();
const recipientEmail=`private-${process.env.TEST_VARIANT||'test'}@example.com`;
const recipientPolicy=await req('/config');
const acceptance={version:recipientPolicy.legal.version,adult:true,terms:true,privacyRead:true,locale:'en'};
try{
 const invitation=await req('/private/owner/invite',{email:recipientEmail});const [rid,token]=invitation.url.split('/').slice(-2);
 const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),jwk=pair.publicKey.export({format:'jwk'}),credential=randomBytes(32);
 const cose=isoCBOR.encode(new Map([[1,2],[3,-7],[-1,1],[-2,Buffer.from(jwk.x,'base64url')],[-3,Buffer.from(jwk.y,'base64url')]]));
 if(process.env.TEST_LEGAL==='true')await req('/private/register/options',{rid,token},403);
 const start=await req('/private/register/options',{rid,token,acceptance});
 assert.equal(start.options.user.name,recipientEmail+' · iwill receive');
 assert.equal(Buffer.from(start.options.user.id,'base64url').toString(),rid);
 assert.equal(start.options.rp.id,new URL(base).hostname);
 const auth=Buffer.concat([sha('127.0.0.1'),Buffer.from([0x45]),Buffer.alloc(4),Buffer.alloc(16),Buffer.from([0,32]),credential,Buffer.from(cose)]);
 const client=Buffer.from(JSON.stringify({type:'webauthn.create',challenge:start.options.challenge,origin:base,crossOrigin:false}));
 const response={id:enc(credential),rawId:enc(credential),type:'public-key',clientExtensionResults:{},response:{clientDataJSON:enc(client),attestationObject:enc(isoCBOR.encode(new Map([['fmt','none'],['attStmt',new Map()],['authData',auth]]))),transports:['internal']}};
 const rsa=generateKeyPairSync('rsa',{modulusLength:2048});
 const registration={rid,token,acceptance,id:start.id,response,publicKey:rsa.publicKey.export({format:'jwk'}),vault:{iv:randomBytes(12).toString('base64'),data:randomBytes(64).toString('base64'),salt:randomBytes(32).toString('base64')}};
 await req('/private/register/verify',{...registration,response:{...response,clientExtensionResults:{prf:{results:{first:'must-not-send'}}}}},400);
 await req('/private/register/verify',registration);await req('/private/register/verify',registration,403);
 let counter=0;
 async function open(expected){const s=await req('/private/open/options',{rid});const count=Buffer.alloc(4);count.writeUInt32BE(++counter);const ad=Buffer.concat([sha('127.0.0.1'),Buffer.from([5]),count]);const cd=Buffer.from(JSON.stringify({type:'webauthn.get',challenge:s.options.challenge,origin:base,crossOrigin:false}));const res={id:enc(credential),rawId:enc(credential),type:'public-key',clientExtensionResults:{},response:{authenticatorData:enc(ad),clientDataJSON:enc(cd),signature:enc(sign('sha256',Buffer.concat([ad,sha(cd)]),pair.privateKey))}};const body={rid,id:s.id,response:res};await req('/private/open/verify',{...body,response:{...res,clientExtensionResults:{prf:{results:{first:'must-not-send'}}}}},403);const result=await req('/private/open/verify',body,expected);await req('/private/open/verify',body,403);return result;}
 await open(403);
 const publicOptions=await req('/private/open/options',{rid});
 for(const field of ['vault','envelope','payload'])assert.equal(publicOptions[field],undefined,'Pre-authentication response must not expose '+field);
 const payload={iv:randomBytes(12).toString('base64'),data:randomBytes(80).toString('base64')};
 await req('/private/owner/arm',{payload,envelopes:{[rid]:randomBytes(256).toString('base64')},inactivityDays:30,graceDays:3});
 assert.equal((await req('/private/owner/state')).job.payload,undefined);
 // Latest-mode updates preserve delivery conditions and reject stale/off/fixed jobs.
 const beforeLatest=await req('/private/owner/state');
 assert.equal(beforeLatest.job.version_mode,'fixed');
 const baseArm={payload,envelopes:{[rid]:randomBytes(256).toString('base64')},inactivityDays:30,graceDays:3};
 await req('/private/owner/arm',{...baseArm,versionMode:'latest'},400);
 await req('/private/owner/arm',{...baseArm,versionMode:'latest',sourceId:'new',sourceCreatedAt:2,autoJobId:beforeLatest.job.id},409);
 const latestJob=await req('/private/owner/arm',{...baseArm,versionMode:'latest',sourceId:'first',sourceCreatedAt:1});
 const latestState=await req('/private/owner/state');
 const newerPayload={...payload,data:randomBytes(80).toString('base64')};
 const autoUpdate={...baseArm,payload:newerPayload,versionMode:'latest',sourceId:'new',sourceCreatedAt:2,autoJobId:latestJob.jobId};
 assert.equal((await req('/private/owner/arm',autoUpdate)).updated,true);
 const afterLatest=await req('/private/owner/state');
 assert.equal(afterLatest.job.id,latestJob.jobId);
 assert.equal(afterLatest.job.source_id,'new');assert.equal(afterLatest.job.inactivity_days,30);
 assert.equal(afterLatest.lastActivityAt,latestState.lastActivityAt);
 assert.deepEqual(afterLatest.recipients,latestState.recipients);
 assert.equal((await req('/private/owner/arm',{...autoUpdate,sourceId:'old',sourceCreatedAt:1})).updated,false);
 assert.equal((await req('/private/owner/state')).job.source_id,'new');
 await open(403);
 for(const days of [31,2,1])await req('/dev/run',{days});
 assert.deepEqual((await open(200)).payload,newerPayload,'Only the newest encrypted save is released');
 await req('/private/owner/arm',{...autoUpdate,sourceId:'after-release',sourceCreatedAt:3},409);
 await req('/checkin',{});
 await req('/private/owner/off',{});
 await req('/private/owner/arm',autoUpdate,409);
 assert.equal((await req('/private/owner/state')).job,null,'Background updates must never re-enable sharing');
 await req('/private/owner/arm',baseArm);
 const original=await req('/private/owner/state');
 const ownerVault=await testOwnerVault(req,base);
 await req('/private/owner/reminders/preview',{kind:'reflection'},400);
 await req('/private/owner/reminders/preview',{kind:'release'},400);
 assert.equal(original.emailPreferences.checkin_enabled,false);
 await req('/private/owner/reminders',{...original.emailPreferences,timezone:'UTC'});
 const preferences=(await req('/private/owner/state')).emailPreferences;
 assert.equal(preferences.timezone,'UTC');
 assert.deepEqual((await req('/private/owner/state')).job,original.job,'Reminder settings must not alter sharing');
 assert.deepEqual((await req('/private/owner/state')).recipients,original.recipients,'Reminder settings must not alter passkeys');
 assert.equal((await req('/private/owner/state')).lastActivityAt,original.lastActivityAt);
 await req('/private/owner/reminders',original.emailPreferences,409);
 await req('/private/owner/reminders',{...preferences,checkin_days:0},400);
 const crossReminder=await fetch(base+'/api/private/owner/reminders',{method:'POST',headers:{Origin:'https://wrong-origin.invalid',Cookie:cookie,'Content-Type':'application/json'},body:JSON.stringify(preferences)});
 assert.equal(crossReminder.status,403);

 // A second authenticated account cannot list, arm, remove or disable the owner's data.
 const ownerCookie=cookie;
 cookie='';await req('/private/owner/vault/state',undefined,401);await req('/private/owner/vault/read',{grant:ownerVault.grant},401);await req('/private/owner/state',undefined,401);await req('/private/owner/reminders',preferences,401);await req('/private/owner/reminders/preview',{kind:'checkin'},401);
 await req('/auth/demo',{profile:'demo'});await acceptPolicy();
 assert.equal((await req('/private/owner/vault/state')).exists,false);
 await req('/private/owner/vault/read',{grant:ownerVault.grant},403);
 await req('/private/owner/vault/read',{grant:ownerVault.device.token},403);
 await req('/private/owner/vault/device/revoke',{grant:ownerVault.device.token,id:ownerVault.device.id},403);
 await req('/private/owner/vault/recover',{proof:ownerVault.proof},403);
 assert.deepEqual((await req('/private/owner/state')).recipients,[]);
 assert.equal((await req('/private/owner/state')).emailPreferences.revision,null);
 await req('/private/owner/arm',{payload,envelopes:{[rid]:randomBytes(256).toString('base64')},inactivityDays:30,graceDays:3},400);
 await req('/private/owner/remove',{rid});await req('/private/owner/off',{});
 cookie=ownerCookie;
 assert.equal((await req('/private/owner/state')).recipients[0].id,rid);
 assert.ok((await req('/private/owner/state')).job,'Another account must not disable this job');
 const rejected=await fetch(base+'/api/private/owner/off',{method:'POST',headers:{Origin:'https://wrong-origin.invalid',Cookie:cookie,'Content-Type':'application/json'},body:'{}'});
 assert.equal(rejected.status,403,'Cross-origin writes must be rejected');
 await open(403);await req('/dev/run',{days:31});await open(403);await req('/dev/run',{days:2});await open(403);await req('/dev/run',{days:1});assert.deepEqual((await open(200)).payload,payload);
 await req('/checkin',{});await open(403);
 await req('/private/owner/arm',{payload,envelopes:{[rid]:randomBytes(256).toString('base64')},inactivityDays:30,graceDays:3});
 await req('/dev/run',{days:31});await req('/checkin',{});assert.equal((await req('/private/owner/state')).job.warning_at,null);await open(403);
 await req('/private/owner/off',{});await open(403);
 if(staging){
  await req('/private/owner/arm',{payload,envelopes:{[rid]:randomBytes(256).toString('base64')},inactivityDays:30,graceDays:3});
  for(const days of [30,3,1])await req('/private/owner/test/advance',{days});
  assert.deepEqual((await open(200)).payload,payload);
  await req('/private/owner/test/reset',{});
  assert.equal((await req('/state')).user.clock_offset,0);
  const reset=await req('/private/owner/state');
  assert.equal(reset.job,null);assert.equal(reset.recipients[0].id,rid);assert.ok(reset.recipients[0].verified_at);
  await open(403);
 }else{
  await req('/private/owner/test/advance',{days:1},403);
  await req('/private/owner/test/reset',{},403);
 }
 console.log('PASS: signed passkeys, replay rejection, pre-release secrecy, account isolation, origin checks, grace/reminder gating, post-release access, check-in/off revocation, test timeline boundaries');
}finally{await req('/dev/reset-test',{});}
