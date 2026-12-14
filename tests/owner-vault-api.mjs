import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,createHash,sign} from 'node:crypto';
import {isoCBOR} from '@simplewebauthn/server/helpers';
export async function testOwnerVault(req,base){
 const root='/private/owner/vault/', sha=b=>createHash('sha256').update(b).digest(),enc=b=>Buffer.from(b).toString('base64url');
 const random64=n=>randomBytes(n).toString('base64'),box=n=>({iv:random64(12),data:random64(n)});
 const before=await req('/private/owner/state');
 const account=(await req('/state')).user;
 assert.equal((await req(root+'state')).exists,false);
 await req(root+'read',{grant:'invalid'},403);await req(root+'recover',{proof:random64(32)},403);
 async function enroll(token,initial){
  const start=await req(root+'register/options',token?{grant:token}:{});
  assert.equal(start.options.user.name,account.email+' · iwill sync');
  assert.equal(Buffer.from(start.options.user.id,'base64url').toString(),'owner:'+account.id,'Display names must not change existing credential user handles');
  assert.equal(start.options.rp.id,new URL(base).hostname);
  const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'}),jwk=pair.publicKey.export({format:'jwk'}),id=randomBytes(32);
  const cose=isoCBOR.encode(new Map([[1,2],[3,-7],[-1,1],[-2,Buffer.from(jwk.x,'base64url')],[-3,Buffer.from(jwk.y,'base64url')]]));
  const auth=Buffer.concat([sha('127.0.0.1'),Buffer.from([0x45]),Buffer.alloc(4),Buffer.alloc(16),Buffer.from([0,32]),id,Buffer.from(cose)]);
  const client=Buffer.from(JSON.stringify({type:'webauthn.create',challenge:start.options.challenge,origin:base,crossOrigin:false}));
  const response={id:enc(id),rawId:enc(id),type:'public-key',clientExtensionResults:{},response:{clientDataJSON:enc(client),attestationObject:enc(isoCBOR.encode(new Map([['fmt','none'],['attStmt',new Map()],['authData',auth]]))),transports:['internal']}};
  const body={...initial,label:'My test device',id:start.id,response,wrappedKey:box(48),grant:token};
  if(initial){
   await req(root+'register/verify',{...body,recoveryBox:box(48),recoveryHash:undefined},400);
   await req(root+'register/verify',{...body,recoveryBox:undefined,recoveryHash:random64(32)},400);
   await req(root+'register/verify',{...body,recoveryBox:null,recoveryHash:null},400);
  }
  const saved=await req(root+'register/verify',body);
  await req(root+'register/verify',body,403);
  return {grant:saved.grant,id:enc(id),pair,wrapped:body.wrappedKey,counter:0};
 }
 const proof=random64(32),payload=box(96);
 const one=await enroll(undefined,{vaultId:crypto.randomUUID(),salt:random64(32),recoveryHash:sha(proof).toString('base64'),recoveryBox:box(48),payload});
 const state=await req(root+'state');assert.equal(state.exists,true);assert.equal(state.keys.length,1);
 assert.equal(state.hasRecovery,true,'Existing recovery-enabled backups remain compatible');
 assert.equal(state.payload,undefined);assert.equal(state.recoveryHash,undefined);
 assert.deepEqual((await req(root+'read',{grant:one.grant})).payload,payload);
 await req(root+'write',{clientVersion:3,deletedSources:[],grant:one.grant,revision:0,payload},400);
 await req(root+'write',{grant:one.grant,revision:1,payload:box(120)},409);
 assert.deepEqual((await req(root+'read',{grant:one.grant})).payload,payload,'Old clients cannot erase encrypted drafts');
 await req(root+'write',{clientVersion:2,grant:one.grant,revision:1,payload:box(120)},409);
 if(before.job){
  await req(root+'write',{clientVersion:3,deletedSources:[before.job.source_id||'unknown-source'],grant:one.grant,revision:1,payload:box(120)},409);
  assert.deepEqual((await req(root+'read',{grant:one.grant})).payload,payload,'Trash cannot invalidate an active delivery copy');
 }
 const newer=box(120);
 await req(root+'write',{clientVersion:3,deletedSources:[],grant:one.grant,revision:1,payload:newer});
 await req(root+'write',{clientVersion:3,deletedSources:[],grant:one.grant,revision:1,payload},409);
 assert.deepEqual((await req(root+'read',{grant:one.grant})).payload,newer);
 await req(root+'register/options',{},403);
 async function unlock(key,expected=200){
  const start=await req(root+'unlock/options',{});
  const counter=Buffer.alloc(4);counter.writeUInt32BE(++key.counter);
  const ad=Buffer.concat([sha('127.0.0.1'),Buffer.from([5]),counter]);
  const cd=Buffer.from(JSON.stringify({type:'webauthn.get',challenge:start.options.challenge,origin:base,crossOrigin:false}));
  const response={id:key.id,rawId:key.id,type:'public-key',clientExtensionResults:{},response:{authenticatorData:enc(ad),clientDataJSON:enc(cd),signature:enc(sign('sha256',Buffer.concat([ad,sha(cd)]),key.pair.privateKey))}};
  const result=await req(root+'unlock/verify',{id:start.id,response},expected);
  await req(root+'unlock/verify',{id:start.id,response},403);return result;
 }
 const access=await unlock(one);assert.deepEqual(access.wrappedKey,one.wrapped);
 await req(root+'recover',{proof:random64(32)},403);
 const recovery=await req(root+'recover',{proof});
 assert.deepEqual((await req(root+'read',{grant:recovery.grant})).payload,newer);
 const two=await enroll(recovery.grant);
 assert.equal((await req(root+'state')).keys.length,2);
 await req(root+'remove-key',{grant:two.grant,id:one.id});
 await unlock(one,403);await unlock(two);
 await req(root+'remove-key',{grant:two.grant,id:two.id},409);
 
 const active=(await unlock(two)).grant;
 const nextProof=random64(32);
 await req(root+'recovery',{grant:active,recoveryBox:box(48),recoveryHash:sha(nextProof).toString('base64')});
 await req(root+'recover',{proof},403);
 const recovered=await req(root+'recover',{proof:nextProof});
 assert.deepEqual((await req(root+'read',{grant:recovered.grant})).payload,newer);
 await req(root+'lock',{grant:two.grant});

 await req(root+'read',{grant:two.grant},403);
 // Body limit also handles missing/streamed Content-Length via Hono.
 await req(root+'write',{clientVersion:3,deletedSources:[],grant:recovery.grant,revision:2,payload:box(950000)},413);
 // Personal-device access requires an existing unlock, stays account-bound,
 // and never accepts client plaintext or stores any decryption key material.
 await req(root+'device/register',{grant:'bad',label:'Mac'},403);
 const device=await req(root+'device/register',{grant:recovered.grant,label:'Mac'});
 const devices=(await req(root+'state')).devices;
 assert.equal(devices.length,1);assert.equal(devices[0].id,device.id);
 assert.equal(devices[0].token,undefined);assert.equal(devices[0].token_hash,undefined);
 assert.deepEqual((await req(root+'read',{grant:device.token})).payload,newer);
 await req(root+'device/revoke',{grant:'bad',id:device.id},403);
 // No session, even with the personal-device token, must be denied.
 const anonymous=await fetch(base+'/api'+root+'read',{method:'POST',headers:{'Content-Type':'application/json','Origin':base},body:JSON.stringify({grant:device.token})});
 assert.ok([401,403].includes(anonymous.status));
 await req(root+'device/revoke',{grant:recovered.grant,id:device.id});
 await req(root+'read',{grant:device.token},403);
 assert.equal((await req(root+'state')).devices.length,0);
 const revokedOnRecovery=await req(root+'device/register',{grant:recovered.grant,label:'iPhone'});
 await req(root+'recovery',{grant:recovered.grant,recoveryBox:box(48),recoveryHash:sha(nextProof).toString('base64')});
 await req(root+'read',{grant:revokedOnRecovery.token},403);
 console.log('PASS: remembered-device ciphertext access, explicit opt-in, no-session denial, local/remote revocation and recovery revocation');
 const after=await req('/private/owner/state');
 assert.deepEqual(after.job,before.job,'Owner sync must not change automatic sharing');
 assert.deepEqual(after.recipients,before.recipients,'Owner sync must not change recipient passkeys');
 assert.deepEqual(after.emailPreferences,before.emailPreferences,'Owner sync must not change reminders');
 assert.equal(after.lastActivityAt,before.lastActivityAt,'Background sync must not postpone sharing');
 console.log('PASS: owner vault signed passkeys, recovery authorization, replay defense, revision conflicts, key revocation, body limits and delivery isolation');
 
 await req(root+'delete',{grant:'bad'},403);
 await req(root+'delete',{grant:recovered.grant});
 assert.equal((await req(root+'state')).exists,false);
 await req(root+'read',{grant:recovered.grant},403);
 const preserved=await req('/private/owner/state');
 assert.deepEqual(preserved.recipients,before.recipients);
 assert.deepEqual(preserved.job,before.job);
 // A fresh opt-in after deletion cannot reuse the old vault or its grants.
 const fresh=await enroll(undefined,{vaultId:crypto.randomUUID(),salt:random64(32),payload});
 const noRecovery=await req(root+'state');assert.equal(noRecovery.hasRecovery,false);
 await req(root+'recover',{proof},403);
 await req(root+'recover',{proof:''},403);
 const passkeyOnly=await unlock(fresh);
 assert.deepEqual((await req(root+'read',{grant:passkeyOnly.grant})).payload,payload);
 await req(root+'recovery',{grant:'bad',recoveryBox:box(48),recoveryHash:sha(proof).toString('base64')},403);
 assert.equal((await req(root+'state')).hasRecovery,false);
 await req(root+'recovery',{grant:fresh.grant,recoveryBox:box(48),recoveryHash:sha(proof).toString('base64')});
 const withRecovery=await req(root+'state');assert.equal(withRecovery.hasRecovery,true);
 assert.equal(withRecovery.context.id,noRecovery.context.id);assert.equal(withRecovery.revision,noRecovery.revision);
 assert.deepEqual(withRecovery.keys,noRecovery.keys.map(k=>({...k})), 'Adding recovery must preserve passkeys');
 const optionalRecovery=await req(root+'recover',{proof});
 assert.deepEqual((await req(root+'read',{grant:optionalRecovery.grant})).payload,payload);
 const final=await req('/private/owner/state');
 assert.deepEqual(final.job,before.job);assert.deepEqual(final.recipients,before.recipients);
 assert.deepEqual(final.emailPreferences,before.emailPreferences);assert.equal(final.lastActivityAt,before.lastActivityAt);
 console.log('PASS: passkey-only setup, absent recovery denial, later opt-in recovery and legacy backup compatibility');
 const remembered=await req(root+'device/register',{grant:fresh.grant,label:'Cross-account test'});
 return {grant:fresh.grant,proof,payload,device:remembered};

}
