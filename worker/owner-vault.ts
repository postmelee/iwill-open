import {Hono} from 'hono';
import {HTTPException} from 'hono/http-exception';
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import {hash,randomToken} from './crypto';
import {validVaultBox,validSalt} from '../shared/owner-vault';
import {passkeyLabel} from './passkey-label';
type Env={DB:D1Database;APP_ORIGIN:string};
type Ctx={Bindings:Env;Variables:{user:{id:string}}};
const q=(e:Env,s:string,...v:unknown[])=>e.DB.prepare(s).bind(...v);
const rp=(e:Env)=>new URL(e.APP_ORIGIN).hostname;
const b64=(a:Uint8Array)=>btoa(String.fromCharCode(...a));
const un64=(s:string)=>Uint8Array.from(atob(s),x=>x.charCodeAt(0));
const fail=(status:400|403|409,message:string):never=>{throw new HTTPException(status,{message});};
const vault=(e:Env,user:string)=>q(e,'SELECT * FROM owner_vaults WHERE user_id=?',user).first<any>();
async function challenge(e:Env,user:string,purpose:string,value:string){
 await q(e,'DELETE FROM owner_vault_challenges WHERE expires_at<?',Date.now()).run();
 const id=crypto.randomUUID();await q(e,'INSERT INTO owner_vault_challenges VALUES (?,?,?,?,?)',id,user,purpose,value,Date.now()+300000).run();return id;
}
async function consume(e:Env,user:string,id:string,purpose:string){
 if(typeof id!=='string')return fail(403,'challenge_expired');
 const r=await q(e,'DELETE FROM owner_vault_challenges WHERE id=? AND user_id=? AND purpose=? AND expires_at>? RETURNING challenge',id,user,purpose,Date.now()).first<{challenge:string}>();
 if(!r)return fail(403,'challenge_expired');return r.challenge;
}
async function grant(e:Env,user:string){
 await q(e,'DELETE FROM owner_vault_grants WHERE expires_at<?',Date.now()).run();
 const token=randomToken();await q(e,'INSERT INTO owner_vault_grants VALUES (?,?,?)',await hash(token),user,Date.now()+3600000).run();return token;
}
async function authorize(e:Env,user:string,token:unknown){
 if(typeof token!=='string'||token.length>100)return fail(403,'vault_locked');
 const digest=await hash(token);
 if(!await q(e,'SELECT hash FROM owner_vault_grants WHERE user_id=? AND hash=? AND expires_at>?',user,digest,Date.now()).first()&&!await q(e,'SELECT id FROM owner_vault_devices WHERE user_id=? AND token_hash=?',user,digest).first())return fail(403,'vault_locked');
}
export const ownerVault=new Hono<Ctx>();
ownerVault.onError((error,c)=>c.json({error:error instanceof HTTPException?error.message:'vault_request_failed'},error instanceof HTTPException?error.status:400));
ownerVault.get('/state',async c=>{
 const user=c.get('user').id,v=await vault(c.env,user);
 if(!v)return c.json({exists:false,userId:user});
 const keys=await q(c.env,'SELECT id,label,created_at FROM owner_vault_keys WHERE user_id=? ORDER BY created_at',user).all();
 const devices=await q(c.env,'SELECT id,label,created_at FROM owner_vault_devices WHERE user_id=? ORDER BY created_at',user).all();
 return c.json({exists:true,devices:devices.results,context:{id:v.id,userId:user,salt:v.salt},revision:v.revision,updatedAt:v.updated_at,hasRecovery:!!v.recovery_hash,keys:keys.results});
});
// This credential can fetch ciphertext only in an authenticated account session.
// It never contains the master key, PRF output, or a server-decryptable wrapper.
ownerVault.post('/device/register',async c=>{
 const u=c.get('user').id,b=await c.req.json();await authorize(c.env,u,b.grant);
 if(typeof b.label!=='string'||!b.label.trim()||b.label.length>80)return fail(400,'invalid_label');
 const id=crypto.randomUUID(),token=randomToken();
 const saved=await q(c.env,'INSERT INTO owner_vault_devices (id,user_id,token_hash,label,created_at) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM owner_vault_devices WHERE user_id=?)<16',id,u,await hash(token),b.label.trim(),Date.now(),u).run();
 if(!saved.meta.changes)return fail(409,'device_limit');
 return c.json({id,token});
});
ownerVault.post('/device/revoke',async c=>{
 const u=c.get('user').id,b=await c.req.json();await authorize(c.env,u,b.grant);
 if(typeof b.id!=='string')return fail(400,'invalid_device');
 await q(c.env,'DELETE FROM owner_vault_devices WHERE user_id=? AND id=?',u,b.id).run();
 return c.json({ok:true});
});
ownerVault.post('/register/options',async c=>{
 const u=c.get('user').id,{grant:token}=await c.req.json(),v=await vault(c.env,u);
 if(v)await authorize(c.env,u,token);
 const keys=await q(c.env,'SELECT credential FROM owner_vault_keys WHERE user_id=?',u).all<any>();
 if(keys.results.length>=8)return fail(400,'key_limit');
 const owner=await q(c.env,'SELECT email,name FROM users WHERE id=?',u).first<{email:string;name:string}>();
 if(!owner)return fail(403,'account_unavailable');
 const options=await generateRegistrationOptions({rpName:'iwill',rpID:rp(c.env),...passkeyLabel(owner.email,owner.name,'owner'),userID:new TextEncoder().encode('owner:'+u),attestationType:'none',excludeCredentials:keys.results.map(k=>{const p=JSON.parse(k.credential);return {id:p.id,transports:p.transports};}),authenticatorSelection:{residentKey:'required',userVerification:'required'}});
 return c.json({options,id:await challenge(c.env,u,v?'add':'setup',options.challenge)});
});
ownerVault.post('/register/verify',async c=>{
 const u=c.get('user').id,b=await c.req.json(),v=await vault(c.env,u);
 if(v)await authorize(c.env,u,b.grant);
 if(typeof b.label!=='string'||!b.label.trim()||b.label.length>80)return fail(400,'invalid_label');
 if(!validVaultBox(b.wrappedKey,64)||b.wrappedKey.data.length!==64||b.response?.clientExtensionResults?.prf)return fail(400,'invalid_vault');
 // Old clients may still provide a recovery wrapper. New setups need only a
 // passkey; missing recovery is explicitly disabled, never a server fallback.
 const hasRecovery=b.recoveryBox!==undefined||b.recoveryHash!==undefined;
 if(!v&&(!validVaultBox(b.payload)||!validSalt(b.salt)||typeof b.vaultId!=='string'||!/^[0-9a-f-]{36}$/.test(b.vaultId)||
  (hasRecovery&&(!validVaultBox(b.recoveryBox,64)||b.recoveryBox.data.length!==64||!validSalt(b.recoveryHash)))))return fail(400,'invalid_vault');
 const result=await verifyRegistrationResponse({response:b.response,expectedChallenge:await consume(c.env,u,b.id,v?'add':'setup'),expectedOrigin:c.env.APP_ORIGIN,expectedRPID:rp(c.env),requireUserVerification:true});
 if(!result.verified||!result.registrationInfo)return fail(403,'invalid_passkey');
 const credential=result.registrationInfo.credential;
 const statements=[];
 if(!v)statements.push(q(c.env,'INSERT INTO owner_vaults (user_id,id,salt,recovery_box,recovery_hash,payload,updated_at) VALUES (?,?,?,?,?,?,?)',u,b.vaultId,b.salt,hasRecovery?JSON.stringify(b.recoveryBox):'',hasRecovery?b.recoveryHash:'',JSON.stringify(b.payload),Date.now()));
 statements.push(q(c.env,'INSERT INTO owner_vault_keys (id,user_id,label,credential,wrapped_key,created_at) SELECT ?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM owner_vault_keys WHERE user_id=?)<8',credential.id,u,b.label.trim(),JSON.stringify({...credential,publicKey:b64(credential.publicKey)}),JSON.stringify(b.wrappedKey),Date.now(),u));
 const saved=await c.env.DB.batch(statements);
 if(!saved.at(-1)?.meta.changes)return fail(409,'key_limit');
 return c.json({grant:await grant(c.env,u)});
});
ownerVault.post('/unlock/options',async c=>{
 const u=c.get('user').id;
 const keys=await q(c.env,'SELECT credential FROM owner_vault_keys WHERE user_id=?',u).all<any>();
 if(!keys.results.length)return fail(403,'vault_unavailable');
 const options=await generateAuthenticationOptions({rpID:rp(c.env),allowCredentials:keys.results.map(r=>{const p=JSON.parse(r.credential);return {id:p.id,transports:p.transports};}),userVerification:'required'});
 return c.json({options,id:await challenge(c.env,u,'unlock',options.challenge)});
});
ownerVault.post('/unlock/verify',async c=>{
 const u=c.get('user').id,b=await c.req.json();
 if(typeof b.response?.id!=='string'||b.response?.clientExtensionResults?.prf)return fail(403,'invalid_passkey');
 const row=await q(c.env,'SELECT * FROM owner_vault_keys WHERE user_id=? AND id=?',u,b.response.id).first<any>();
 if(!row)return fail(403,'invalid_passkey');
 const p=JSON.parse(row.credential);
 const result=await verifyAuthenticationResponse({response:b.response,expectedChallenge:await consume(c.env,u,b.id,'unlock'),expectedOrigin:c.env.APP_ORIGIN,expectedRPID:rp(c.env),credential:{...p,publicKey:un64(p.publicKey)},requireUserVerification:true});
 if(!result.verified)return fail(403,'invalid_passkey');
 const saved=await q(c.env,'UPDATE owner_vault_keys SET credential=? WHERE user_id=? AND id=? AND credential=?',JSON.stringify({...p,counter:result.authenticationInfo.newCounter}),u,row.id,row.credential).run();
 if(!saved.meta.changes)return fail(409,'retry');
 return c.json({grant:await grant(c.env,u),wrappedKey:JSON.parse(row.wrapped_key)});
});
ownerVault.post('/recover',async c=>{
 const u=c.get('user').id,{proof}=await c.req.json(),v=await vault(c.env,u);
 if(!v||!v.recovery_hash||!v.recovery_box||!validSalt(proof)||await hash(proof)!==v.recovery_hash)return fail(403,'wrong_recovery');
 // Proof is domain-separated from encryption key material. Neither the recovery
 // secret nor PRF output is sent to the server.
 return c.json({grant:await grant(c.env,u),wrappedKey:JSON.parse(v.recovery_box)});
});
ownerVault.post('/read',async c=>{
 const u=c.get('user').id,{grant:token}=await c.req.json();await authorize(c.env,u,token);
 const v=await vault(c.env,u);return c.json({payload:JSON.parse(v.payload),revision:v.revision,updatedAt:v.updated_at,deletedSources:JSON.parse(v.deleted_sources)});
});
ownerVault.post('/write',async c=>{
 const u=c.get('user').id,b=await c.req.json();await authorize(c.env,u,b.grant);
 // Old clients would silently drop encrypted trash markers or revision drafts.
 if(b.clientVersion!==3)return fail(409,'client_update_required');
 if(!Array.isArray(b.deletedSources)||b.deletedSources.length>11000||b.deletedSources.some((id:unknown)=>typeof id!=='string'||!id||id.length>200))return fail(400,'invalid_deletions');
 if(!validVaultBox(b.payload)||!Number.isSafeInteger(b.revision)||b.revision<1)return fail(400,'invalid_vault');
 const saved=await q(c.env,`UPDATE owner_vaults SET payload=?,deleted_sources=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=? AND NOT EXISTS (SELECT 1 FROM private_jobs j WHERE j.user_id=? AND json_array_length(?)>0 AND (j.source_id IS NULL OR j.source_id IN (SELECT value FROM json_each(?))))`,JSON.stringify(b.payload),JSON.stringify(b.deletedSources),Date.now(),u,b.revision,u,JSON.stringify(b.deletedSources),JSON.stringify(b.deletedSources)).run();
 if(!saved.meta.changes)return fail(409,'vault_conflict');
 return c.json({revision:b.revision+1});
});
ownerVault.post('/lock',async c=>{
 const u=c.get('user').id,{grant:token}=await c.req.json();if(typeof token==='string')await q(c.env,'DELETE FROM owner_vault_grants WHERE user_id=? AND hash=?',u,await hash(token)).run();return c.json({ok:true});
});
ownerVault.post('/remove-key',async c=>{
 const u=c.get('user').id,b=await c.req.json();await authorize(c.env,u,b.grant);
 if(typeof b.id!=='string')return fail(400,'invalid_key');
 const saved=await q(c.env,'DELETE FROM owner_vault_keys WHERE user_id=? AND id=? AND (SELECT COUNT(*) FROM owner_vault_keys WHERE user_id=?)>1',u,b.id,u).run();
 if(!saved.meta.changes)return fail(409,'keep_one_key');
 await q(c.env,'DELETE FROM owner_vault_grants WHERE user_id=? AND hash<>?',u,await hash(b.grant)).run();
 await q(c.env,'DELETE FROM owner_vault_devices WHERE user_id=?',u).run();
 return c.json({ok:true});
});

ownerVault.post('/delete',async c=>{
 const u=c.get('user').id,{grant:token}=await c.req.json();await authorize(c.env,u,token);
 await q(c.env,'DELETE FROM owner_vaults WHERE user_id=?',u).run();
 return c.json({ok:true});
});
ownerVault.post('/recovery',async c=>{
 const u=c.get('user').id,b=await c.req.json();await authorize(c.env,u,b.grant);
 if(!validVaultBox(b.recoveryBox,64)||b.recoveryBox.data.length!==64||!validSalt(b.recoveryHash))return fail(400,'invalid_vault');
 await c.env.DB.batch([
 q(c.env,'UPDATE owner_vaults SET recovery_box=?,recovery_hash=? WHERE user_id=?',JSON.stringify(b.recoveryBox),b.recoveryHash,u),
 q(c.env,'DELETE FROM owner_vault_grants WHERE user_id=? AND hash<>?',u,await hash(b.grant)),
 q(c.env,'DELETE FROM owner_vault_devices WHERE user_id=?',u)
 ]);
 return c.json({ok:true});
});
