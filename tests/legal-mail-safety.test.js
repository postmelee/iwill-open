import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {beforeEach,afterEach,it,expect} from 'vitest';
import {acceptLegal,legalState,needsLegal} from '../worker/legal';
import {LEGAL_VERSION} from '../shared/legal';
import {reserveMail,mailSuppressed,addressHash,preferenceToken,preferenceAddress} from '../worker/mail-safety';
import {expireHistory} from '../worker/retention';
let db,e;
function prepare(sql){let args=[];return {bind(...a){args=a;return this;},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};},async first(){return db.prepare(sql).get(...args)||null;},async all(){return {results:db.prepare(sql).all(...args)};}};}
beforeEach(()=>{db=new DatabaseSync(':memory:');for(const f of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+f,'utf8'));e={DB:{prepare,async batch(ss){db.exec('BEGIN');try{const out=[];for(const s of ss)out.push(await s.run());db.exec('COMMIT');return out;}catch(err){db.exec('ROLLBACK');throw err;}}},ENCRYPTION_KEY:'fake-test-key',LEGAL_ENFORCEMENT:'required',APP_ENV:'production'};db.prepare('INSERT INTO users(id,email,name,created_at,last_activity_at) VALUES (?,?,?,?,?)').run('u','owner@test.invalid','Tester',1,1);});
afterEach(()=>db.close());
const acceptance={version:LEGAL_VERSION,adult:true,terms:true,privacyRead:true,locale:'ko'};
it('does not infer adult status or fabricate agreement, rejects stale versions and false/string attestations',async()=>{
 expect((await legalState(e,'u')).required).toBe(true);
 for(const input of [{...acceptance,adult:false},{...acceptance,adult:'true'},{...acceptance,terms:false},{...acceptance,privacyRead:false},{...acceptance,version:'old'},{...acceptance,locale:'xx'}])await expect(acceptLegal(e,'u',input)).rejects.toThrow('invalid_acceptance');
 expect(db.prepare('SELECT COUNT(*) n FROM legal_acceptances').get().n).toBe(0);
});
it('requires new final acceptance without promoting old or preview records',async()=>{
 const insert=db.prepare('INSERT INTO legal_acceptances VALUES (?,?,?,?,?,1,1,1)');
 insert.run('u','2026-10-24-rc.2','preview',1,'ko');
 insert.run('u',LEGAL_VERSION,'preview',2,'ko');
 insert.run('u','old-published','published',3,'ko');
 const state=await legalState(e,'u');expect(state.required).toBe(true);expect(state.preview).toBe(false);expect(state.available).toBe(true);expect(state.acceptedAt).toBe(null);
 expect(db.prepare('SELECT COUNT(*) n FROM legal_acceptances').get().n).toBe(3);
 const before=Date.now();await acceptLegal(e,'u',{...acceptance,locale:'en',accepted_at:1,user_id:'other'});
 const first=db.prepare("SELECT * FROM legal_acceptances WHERE version=? AND scope='published'").get(LEGAL_VERSION);
 expect(first.user_id).toBe('u');expect(first.locale).toBe('en');expect(first.accepted_at).toBeGreaterThanOrEqual(before);
 await acceptLegal(e,'u',acceptance);
 expect(db.prepare("SELECT * FROM legal_acceptances WHERE version=? AND scope='published'").get(LEGAL_VERSION)).toEqual(first);
 expect((await legalState(e,'u')).required).toBe(false);expect((await legalState(e,'other')).required).toBe(true);
 expect(db.prepare("SELECT COUNT(*) n FROM legal_acceptances WHERE scope='preview'").get().n).toBe(2);
 await expect(acceptLegal({...e,LEGAL_ENFORCEMENT:'off'},'u',acceptance)).rejects.toThrow('policy_not_active');
});
it('keeps read/export/unlock/delete/check-in paths accessible while gating new writes and invites',()=>{
 for(const path of ['/api/private/owner/vault/read','/api/private/owner/vault/unlock/verify','/api/checkin','/api/private/owner/off'])expect(needsLegal(path,'POST')).toBe(false);
 for(const path of ['/api/private/owner/invite','/api/private/owner/arm','/api/private/owner/vault/write'])expect(needsLegal(path,'POST')).toBe(true);
});
it('atomically caps concurrent invites, normalizes recipients, and never resets counters on recipient deletion',async()=>{
 const outcomes=await Promise.allSettled(Array.from({length:8},(_,i)=>reserveMail(e,'u',`target${i}@test.invalid`,'i'+i,'invite')));
 expect(outcomes.filter(r=>r.status==='fulfilled')).toHaveLength(3);
 await expect(reserveMail(e,'u',' TARGET0@TEST.INVALID ','again','invite')).rejects.toThrow('invitation_rate_limited');
 expect(db.prepare('SELECT COUNT(*) n FROM mail_budget_events').get().n).toBe(3);
 expect(JSON.stringify(db.prepare('SELECT * FROM mail_budget_events').all())).not.toContain('@');
});
it('reuses event reservations on retries but rejects different recipients and preserves global scheduled capacity',async()=>{
 await reserveMail(e,'u','a@test.invalid','same','scheduled');await reserveMail(e,'u','a@test.invalid','same','scheduled');
 expect(db.prepare('SELECT COUNT(*) n FROM mail_budget_events').get().n).toBe(1);
 await expect(reserveMail(e,'u','b@test.invalid','same','scheduled')).rejects.toThrow('mail_event_mismatch');
 const insert=db.prepare('INSERT INTO mail_budget_events VALUES (?,?,?,?,?)');for(let i=0;i<40;i++)insert.run('budget'+i,'interactive','other'+i,'other'+i,Date.now());
 await expect(reserveMail(e,'u','b@test.invalid','interactive','interactive')).rejects.toThrow('mail_budget_limited');
 await expect(reserveMail(e,'u','b@test.invalid','scheduled','scheduled')).resolves.toBeUndefined();
});
it('blocks global rolling day/month and recipient limits independently',async()=>{
 const insert=db.prepare('INSERT INTO mail_budget_events VALUES (?,?,?,?,?)');const time=Date.now();
 for(let i=0;i<90;i++)insert.run('d'+i,'scheduled','x'+i,'x'+i,time);
 await expect(reserveMail(e,'u','a@test.invalid','blocked','scheduled',time)).rejects.toThrow('mail_budget_limited');
 db.exec('DELETE FROM mail_budget_events');
 for(let i=0;i<2900;i++)insert.run('m'+i,'scheduled','x'+i,'x'+i,time-2*86400000);
 await expect(reserveMail(e,'u','a@test.invalid','month','scheduled',time)).rejects.toThrow('mail_budget_limited');
 db.exec('DELETE FROM mail_budget_events');
 const address=await addressHash(e,'a@test.invalid');for(let i=0;i<10;i++)insert.run('r'+i,'scheduled','x'+i,address,time);
 await expect(reserveMail(e,'u','a@test.invalid','recipient','scheduled',time)).rejects.toThrow('mail_budget_limited');
});
it('preference tokens expose neither address nor key, cannot guess another address, expire after 180 days',async()=>{
 const token=await preferenceToken(e,'A@test.invalid');expect(token).not.toContain('@');expect(await preferenceAddress(e,'bogus')).toBe(null);
 const row=await preferenceAddress(e,token);expect(row.address_hash).toBe(await addressHash(e,'a@test.invalid'));
 db.prepare('INSERT INTO mail_suppressions VALUES (?,?,?)').run(row.address_hash,'invitations',Date.now());
 expect(await mailSuppressed(e,'a@test.invalid','invitation')).toBe(true);expect(await mailSuppressed(e,'a@test.invalid','release')).toBe(false);
 db.exec("UPDATE mail_suppressions SET scope='all'");expect(await mailSuppressed(e,'A@test.invalid','release')).toBe(true);expect(await mailSuppressed(e,'other@test.invalid','release')).toBe(false);
 db.exec('UPDATE mail_preference_tokens SET expires_at=0');expect(await preferenceAddress(e,token)).toBe(null);
});
it('cascades account acceptance deletion while retaining bounded pseudonymous abuse counters',async()=>{
 await acceptLegal(e,'u',acceptance);await reserveMail(e,'u','a@test.invalid','retain','invite');db.exec("DELETE FROM users WHERE id='u'");
 expect(db.prepare('SELECT COUNT(*) n FROM legal_acceptances').get().n).toBe(0);expect(db.prepare('SELECT COUNT(*) n FROM mail_budget_events').get().n).toBe(1);
 await expireHistory(e,Date.now()+31*86400000);expect(db.prepare('SELECT COUNT(*) n FROM mail_budget_events').get().n).toBe(0);
});

it('preference HTTP endpoint requires a valid token and same origin; reads never opt out and links cannot unblock',async()=>{
 const {default:worker}=await import('../worker/index');const origin='https://iwill.test';const env={...e,APP_ORIGIN:origin};
 const token=await preferenceToken(e,'a@test.invalid');
 const call=(body,source=origin)=>worker.fetch(new Request(origin+'/api/mail/preferences',{method:'POST',headers:{Origin:source,'Content-Type':'application/json'},body:JSON.stringify(body)}),env,{});
 expect((await call({token,scope:'all'},'https://attacker.test')).status).toBe(403);
 expect((await call({token:'x'.repeat(43),scope:'all'})).status).toBe(410);
 expect((await call({token,action:'read'})).status).toBe(200);expect(await mailSuppressed(e,'a@test.invalid','invitation')).toBe(false);
 expect((await call({token,scope:'invitations'})).status).toBe(200);expect(await mailSuppressed(e,'a@test.invalid','invitation')).toBe(true);
 expect((await call({token,scope:'all'})).status).toBe(200);
 const stale=await call({token,scope:'invitations'});expect(stale.status).toBe(200);expect((await stale.json()).scope).toBe('all');expect(await mailSuppressed(e,'a@test.invalid','release')).toBe(true);
 expect((await call({token,scope:'none'})).status).toBe(400);
});

it('counts dispatched invitations and scheduled mail together, then revalidates old unsent reservations',async()=>{
 const time=Date.now(),insert=db.prepare('INSERT INTO mail_budget_events VALUES (?,?,?,?,?)');
 await reserveMail(e,'u','a@test.invalid','old','scheduled',time-2*86400000);
 for(let i=0;i<90;i++)insert.run('mixed'+i,i<20?'interactive':'scheduled','x'+i,'x'+i,time);
 await expect(reserveMail(e,'u','a@test.invalid','old','scheduled',time)).rejects.toThrow('mail_budget_limited');
 expect(db.prepare("SELECT created_at FROM mail_budget_events WHERE id='old'").get().created_at).toBe(time-2*86400000);
 db.exec("DELETE FROM mail_budget_events WHERE id='mixed0'");
 const attempts=await Promise.allSettled([reserveMail(e,'u','a@test.invalid','old','scheduled',time),reserveMail(e,'u','b@test.invalid','new','interactive',time)]);
 expect(attempts.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 expect(db.prepare('SELECT count(*) n FROM mail_budget_events WHERE created_at>?').get(time-86400000).n).toBe(90);
 // HMAC operations may complete in either order. Retry the actual winner;
 // the loser must remain blocked until capacity becomes available.
 const oldWon=attempts[0].status==='fulfilled';
 await expect(reserveMail(e,'u',oldWon?'a@test.invalid':'b@test.invalid',oldWon?'old':'new',oldWon?'scheduled':'interactive',time)).resolves.toBeUndefined();
 await expect(reserveMail(e,'u',oldWon?'b@test.invalid':'a@test.invalid',oldWon?'new':'old',oldWon?'interactive':'scheduled',time)).rejects.toThrow('mail_budget_limited');
 if(!oldWon){
  expect(db.prepare("SELECT created_at FROM mail_budget_events WHERE id='old'").get().created_at).toBe(time-2*86400000);
  db.exec("DELETE FROM mail_budget_events WHERE id='mixed1'");
 }
 await expect(reserveMail(e,'u','a@test.invalid','old','scheduled',time)).resolves.toBeUndefined();
 expect(db.prepare("SELECT created_at FROM mail_budget_events WHERE id='old'").get().created_at).toBe(time);
 expect(db.prepare('SELECT count(*) n FROM mail_budget_events WHERE created_at>?').get(time-86400000).n).toBe(90);
});
