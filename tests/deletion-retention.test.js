import {DatabaseSync} from 'node:sqlite';
import {readdirSync,readFileSync} from 'node:fs';
import {beforeEach,afterEach,it,expect} from 'vitest';
import {deleteAccount} from '../worker/account-deletion';
import {expireHistory,RETENTION_MS} from '../worker/retention';
let db,e,ledger;const now=1800000000000;
function prepare(sql){let args=[];return {bind(...a){args=a;return this},async run(){const r=db.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}},async first(){return db.prepare(sql).get(...args)||null},async all(){return {results:db.prepare(sql).all(...args)}}};}
beforeEach(()=>{
 ledger=new DatabaseSync(':memory:');ledger.exec(readFileSync('retention-migrations/0001_erasure_ledger.sql','utf8'));
 db=new DatabaseSync(':memory:');for(const f of readdirSync('migrations').filter(f=>f.endsWith('.sql')).sort())db.exec(readFileSync('migrations/'+f,'utf8'));
 e={DB:{prepare,async batch(ss){db.exec('BEGIN');try{const r=[];for(const s of ss)r.push(await s.run());db.exec('COMMIT');return r;}catch(err){db.exec('ROLLBACK');throw err;}}}};
 for(const id of ['test-new','keep-existing']){
 db.prepare('INSERT INTO users(id,email,name,created_at,last_activity_at) VALUES (?,?,?,?,?)').run(id,id+'@test.invalid',id,now,now);
 db.prepare('INSERT INTO sessions VALUES (?,?,?)').run('session-'+id,id,now+100000);
 db.prepare('INSERT INTO owner_vaults(user_id,id,salt,recovery_box,recovery_hash,payload,updated_at) VALUES (?,?,?,?,?,?,?)').run(id,id,'salt','','','ciphertext',now);
 db.prepare('INSERT INTO owner_vault_keys VALUES (?,?,?,?,?,?)').run('key-'+id,id,'key','credential','wrapped',now);
 db.prepare('INSERT INTO private_recipients(id,user_id,email,invite_hash,expires_at) VALUES (?,?,?,?,?)').run('recipient-'+id,id,'recipient@test.invalid','hash',now+100000);
 db.prepare('INSERT INTO private_jobs(user_id,id,payload,envelopes,inactivity_days,grace_days,activity_at,mail_enabled,source_id) VALUES (?,?,?,?,?,?,?,?,?)').run(id,'job-'+id,'cipher','{}',90,7,now,1,'will-'+id);
 }
});
afterEach(()=>{db.close();ledger.close();});
function ledgerAdapter(){
 return {prepare(sql){
  let a=[];
  return {
   bind(...v){a=v;return this},
   async first(){return ledger.prepare(sql).get(...a)||null},
   async all(){return {results:ledger.prepare(sql).all(...a)}},
   async run(){const r=ledger.prepare(sql).run(...a);return {meta:{changes:Number(r.changes)}}}
  };
 }};
}
const count=(t,u)=>db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE user_id=?`).get(u).n;
it('rejects missing, expired, cross-account and cross-session confirmation without deleting anything',async()=>{
 db.prepare('INSERT INTO account_delete_tickets VALUES (?,?,?,?)').run('ticket','test-new','session-test-new',now+100);
 expect(await deleteAccount(e.DB,'test-new','missing','session-test-new',now)).toBe(false);
 expect(await deleteAccount(e.DB,'keep-existing','ticket','session-test-new',now)).toBe(false);
 expect(await deleteAccount(e.DB,'test-new','ticket','other-session',now)).toBe(false);
 expect(await deleteAccount(e.DB,'test-new','ticket','session-test-new',now+100)).toBe(false);
 expect(db.prepare('SELECT COUNT(*) n FROM users').get().n).toBe(2);
});
it('deletes only the confirmed test account, cascades access and sharing, and rejects replay',async()=>{
 db.prepare('INSERT INTO account_delete_tickets VALUES (?,?,?,?)').run('ticket','test-new','session-test-new',now+100);
 expect(await deleteAccount(e.DB,'test-new','ticket','session-test-new',now)).toBe(true);
 for(const t of ['sessions','owner_vaults','owner_vault_keys','private_recipients','private_jobs']){expect(count(t,'test-new')).toBe(0);expect(count(t,'keep-existing')).toBe(1);}
 expect(await deleteAccount(e.DB,'test-new','ticket','session-test-new',now)).toBe(false);
});
it('expires mail history but keeps a blocking outcome until sharing is changed',async()=>{
 db.prepare("INSERT INTO private_mail_outbox(id,user_id,job_id,activity_at,kind,notice,status,created_at,provider_id) VALUES (?,?,?,?,?,?,?,?,?)").run('mail','test-new','job-test-new',now,'warning','encrypted notice','accepted',now-RETENTION_MS-1,'provider');
 db.prepare('INSERT INTO private_mail_receipts VALUES (?,?,?,?,?)').run('receipt','provider','bounced',5,now-RETENTION_MS-1);
 await expireHistory(e,now);
 expect(count('private_mail_outbox','test-new')).toBe(0);
 expect(db.prepare('SELECT COUNT(*) n FROM private_mail_receipts').get().n).toBe(0);
 expect(db.prepare('SELECT delivery_status FROM private_mail_status WHERE id=?').get('mail').delivery_status).toBe('bounced');
 expect(count('private_jobs','keep-existing')).toBe(1);expect(count('owner_vault_keys','keep-existing')).toBe(1);
 db.prepare('DELETE FROM private_jobs WHERE user_id=?').run('test-new');await expireHistory(e,now);
 expect(count('private_mail_guards','test-new')).toBe(0);
});

it('HTTP deletion requires the exact signed-in email, session-bound Google ticket and same origin',async()=>{
 const {default:worker}=await import('../worker/index');const {hash}=await import('../worker/crypto');
 const token='test-session',ticket='test-confirmation',origin='https://iwill.test';
 db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(await hash(token),'test-new',Date.now()+60000);
 db.prepare('INSERT INTO account_delete_tickets VALUES (?,?,?,?)').run(await hash(ticket),'test-new',await hash(token),Date.now()+60000);
 const env={...e,ERASURE_DB:ledgerAdapter(),APP_ORIGIN:origin,APP_ENV:'staging',TESTER_EMAILS:'test-new@test.invalid',LOCAL_DEMO:'false'};
 const send=(email,from=origin,cookies=true)=>worker.fetch(new Request(origin+'/api/account/delete',{method:'POST',headers:{Origin:from,'Content-Type':'application/json',Cookie:`iwill_session=${token}${cookies?`; iwill_delete=${ticket}`:''}`},body:JSON.stringify({email,confirmation:'DELETE'})}),env);
 expect((await send('keep-existing@test.invalid')).status).toBe(403);
 expect((await send('test-new@test.invalid','https://other.test')).status).toBe(403);
 expect((await send('test-new@test.invalid',origin,false)).status).toBe(403);
 expect((await send('test-new@test.invalid')).status).toBe(200);
 expect(db.prepare('SELECT id FROM users WHERE id=?').get('keep-existing').id).toBe('keep-existing');
 expect((await send('test-new@test.invalid')).status).toBe(401);
});

it('external erasure requests survive application DB restoration and re-delete only the intended account',async()=>{
 const {applyErasures}=await import('../worker/erasure-ledger');
 db.prepare('INSERT INTO account_delete_tickets VALUES (?,?,?,?)').run('ticket','test-new','session-test-new',now+100);
 expect(await deleteAccount(e.DB,'test-new','ticket','session-test-new',now,ledgerAdapter())).toBe(true);
 expect(ledger.prepare('SELECT user_id FROM erasure_requests').get().user_id).toBe('test-new');
 db.prepare('INSERT INTO users(id,email,name,created_at,last_activity_at) VALUES (?,?,?,?,?)').run('test-new','test-new@test.invalid','Restored',now,now);
 db.prepare('INSERT INTO sessions VALUES (?,?,?)').run('restored-session','test-new',now+100000);
 await applyErasures(e.DB,ledgerAdapter());
 expect(db.prepare("SELECT id FROM users WHERE id='test-new'").get()).toBeUndefined();
 expect(count('sessions','test-new')).toBe(0);expect(count('owner_vault_keys','keep-existing')).toBe(1);
});
it('a failed external ledger write leaves data untouched',async()=>{
 db.prepare('INSERT INTO account_delete_tickets VALUES (?,?,?,?)').run('ticket','test-new','session-test-new',now+100);
 const broken={prepare(){return {bind(){return this},async run(){throw Error('unavailable')}}}};
 await expect(deleteAccount(e.DB,'test-new','ticket','session-test-new',now,broken)).rejects.toThrow('unavailable');
 expect(count('owner_vault_keys','test-new')).toBe(1);
});
it('restore mode refuses API access and never runs scheduled work',async()=>{
 const {default:worker}=await import('../worker/index');
 const env={RESTORE_MODE:'true',DB:{prepare(){throw Error('must not access restore DB')}},APP_ORIGIN:'https://iwill.test'};
 const response=await worker.fetch(new Request('https://iwill.test/api/config'),env);
 expect(response.status).toBe(503);
 await expect(worker.scheduled({},env)).resolves.toBeUndefined();
});
