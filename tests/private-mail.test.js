import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {beforeEach,afterEach,it,expect,vi} from 'vitest';
import {mailInsert,dispatchMail,livePrivateTick} from '../worker/private-mail';
import {enableReflection,reminderPreferences,saveReminderPreferences,recurringNoticeTick,previewReminder} from '../worker/reminders';
import {mailDiagnostic} from '../worker/mail-diagnostic';
import {DAY} from '../worker/domain';
let db,e,send;
function prepare(sql){let args=[];return {bind(...a){args=a;return this},async run(){const r=db.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}},async first(){return db.prepare(sql).get(...args)||null},async all(){return {results:db.prepare(sql).all(...args)}}};}
beforeEach(()=>{
 vi.useFakeTimers();vi.setSystemTime(1800000000000);
 db=new DatabaseSync(':memory:');
 db.exec('CREATE TABLE oauth_states(id TEXT PRIMARY KEY);');
 db.exec('CREATE TABLE settings(user_id TEXT PRIMARY KEY,timezone TEXT DEFAULT \'Asia/Seoul\',reflection_days INTEGER DEFAULT 30,reflection_months INTEGER DEFAULT 1,checkin_days INTEGER DEFAULT 7,checkin_months INTEGER DEFAULT 0);');
 db.exec('CREATE TABLE users(id TEXT PRIMARY KEY,email TEXT,locale TEXT,last_activity_at INTEGER,clock_offset INTEGER DEFAULT 0,google_sub TEXT,name TEXT,created_at INTEGER);');
 db.exec(readFileSync('migrations/0007_private_pilot.sql','utf8'));db.exec(readFileSync('migrations/0008_private_mail.sql','utf8'));db.exec(readFileSync('migrations/0009_mail_receipts.sql','utf8'));db.exec(readFileSync('migrations/0011_recurring_notices.sql','utf8'));db.exec(readFileSync('migrations/0012_owner_vault.sql','utf8'));db.exec(readFileSync('migrations/0015_deletion_retention.sql','utf8'));db.exec(readFileSync('migrations/0016_legal_mail_safety.sql','utf8'));
 e={DB:{prepare,async batch(ss){db.exec('BEGIN');try{const r=[];for(const s of ss)r.push(await s.run());db.exec('COMMIT');return r}catch(err){db.exec('ROLLBACK');throw err}}},ENCRYPTION_KEY:btoa('a'.repeat(32)),APP_ORIGIN:'https://iwill.example',MAIL_SEND_ENABLED:'true',RESEND_API_KEY:'fake',MAIL_TEST_RECIPIENTS:'owner@example.com,recipient@example.com'};
 db.prepare('INSERT INTO users(id,email,locale,last_activity_at,clock_offset) VALUES (?,?,?,?,?)').run('u','owner@example.com','ko',Date.now()-90*DAY,0);
 db.prepare('INSERT INTO private_recipients(id,user_id,email,invite_hash,expires_at,verified_at) VALUES (?,?,?,?,?,?)').run('r','u','recipient@example.com','hash',Date.now()+DAY,Date.now());
 db.prepare('INSERT INTO private_jobs(user_id,id,payload,envelopes,inactivity_days,grace_days,activity_at,mail_enabled) VALUES (?,?,?,?,?,?,?,?)').run('u','job','PRIVATE_WILL','{"r":"PRIVATE_KEY"}',90,7,Date.now()-90*DAY,1);
 send=vi.spyOn(globalThis,'fetch').mockImplementation(async()=>{const id=crypto.randomUUID();db.prepare('INSERT INTO private_mail_receipts VALUES (?,?,?,?,?)').run(id,id,'delivered',2,Date.now());return Response.json({id});});
});
afterEach(()=>{send.mockRestore();db.close();vi.useRealTimers()});
const prefs=()=>reminderPreferences(e,'u');
const save=async(v)=>saveReminderPreferences(e,'u',{...await prefs(),...v},Date.now());
const tick=()=>recurringNoticeTick(e,{id:'u',clock_offset:0});
const job=()=>db.prepare('SELECT * FROM private_jobs').get();
const rows=()=>db.prepare('SELECT * FROM private_mail_outbox').all();
it('gates each phase on acceptance and sends only fixed notices, then releases',async()=>{
 await livePrivateTick(e,{id:'u',clock_offset:0});expect(job().warning_at).toBe(Date.now());expect(send).toHaveBeenCalledTimes(1);
 await livePrivateTick(e,{id:'u',clock_offset:0});expect(send).toHaveBeenCalledTimes(1);
 await livePrivateTick(e,{id:'u',clock_offset:7*DAY});expect(job().reminder_at).toBe(Date.now()+7*DAY);
 await livePrivateTick(e,{id:'u',clock_offset:8*DAY});expect(job().released_at).toBe(Date.now()+8*DAY);
 expect(rows().map(r=>r.kind)).toEqual(['warning','reminder','release']);expect(rows().every(r=>r.status==='accepted')).toBe(true);
 const bodies=send.mock.calls.map(c=>c[1].body).join('');expect(bodies).not.toMatch(/PRIVATE_WILL|PRIVATE_KEY|attachments/);expect(bodies).toContain('/#private-receive/r');
});
it('does not progress on failure; retries the identical provider event after delay',async()=>{
 send.mockResolvedValueOnce(new Response('',{status:500}));await livePrivateTick(e,{id:'u',clock_offset:0});expect(job().warning_at).toBe(null);
 vi.advanceTimersByTime(300000);await livePrivateTick(e,{id:'u',clock_offset:0});expect(job().warning_at).not.toBe(null);
 expect(send.mock.calls[0][1].body).toBe(send.mock.calls[1][1].body);expect(send.mock.calls[0][1].headers).toEqual(send.mock.calls[1][1].headers);
});
it('cancels retry after check-in and never sends an obsolete generation',async()=>{
 send.mockResolvedValue(new Response('',{status:500}));await livePrivateTick(e,{id:'u',clock_offset:0});
 db.prepare('UPDATE users SET last_activity_at=?').run(Date.now());vi.advanceTimersByTime(300000);await dispatchMail(e,'u');expect(send).toHaveBeenCalledTimes(1);expect(rows()[0].status).toBe('cancelled');
});
it('stops uncertain retries before the provider deduplication window expires',async()=>{
 send.mockRejectedValue(Error('timeout'));await livePrivateTick(e,{id:'u',clock_offset:0});vi.advanceTimersByTime(23*3600000);await dispatchMail(e,'u');expect(send).toHaveBeenCalledTimes(1);expect(rows()[0].error).toBe('retry_window_expired');expect(job().warning_at).toBe(null);
});
it('claims concurrent dispatch once and blocks deleted jobs',async()=>{
 await (await mailInsert(e,'u',{kind:'warning',locale:'en',recipient:'owner@example.com'},'concurrent','job',job().activity_at)).run();
 await Promise.all([dispatchMail(e,'u'),dispatchMail(e,'u')]);expect(send).toHaveBeenCalledTimes(1);
 await (await mailInsert(e,'u',{kind:'warning',locale:'en',recipient:'owner@example.com'},'deleted','job',job().activity_at)).run();db.exec('DELETE FROM private_jobs');await dispatchMail(e,'u');expect(send).toHaveBeenCalledTimes(1);expect(rows()[1].status).toBe('cancelled');
});
it('stores invitation tokens encrypted and cancels registered or removed recipients',async()=>{
 db.exec('UPDATE private_recipients SET verified_at=NULL,credential=NULL');
 const n={kind:'invitation',locale:'en',recipient:'recipient@example.com',recipientId:'r',invitationToken:'a'.repeat(43)};
 await (await mailInsert(e,'u',n,'invite')).run();expect(rows()[0].notice).not.toContain(n.invitationToken);
 await dispatchMail(e,'u');expect(send).toHaveBeenCalledTimes(1);
 await (await mailInsert(e,'u',n,'invite-2')).run();db.exec("UPDATE private_recipients SET credential='registered'");await dispatchMail(e,'u');expect(send).toHaveBeenCalledTimes(1);expect(rows()[1].status).toBe('cancelled');
});

it('waits for a signed delivery receipt, not merely API acceptance',async()=>{
 send.mockResolvedValue(Response.json({id:'waiting'}));await livePrivateTick(e,{id:'u',clock_offset:0});expect(job().warning_at).toBe(null);
 db.prepare('INSERT INTO private_mail_receipts VALUES (?,?,?,?,?)').run('receipt','waiting','delivered',2,Date.now());
 await livePrivateTick(e,{id:'u',clock_offset:0});expect(job().warning_at).toBe(Date.now());expect(send).toHaveBeenCalledTimes(1);
});
it('blocks release after a late bounce or complaint, even after prior delivery',async()=>{
 await livePrivateTick(e,{id:'u',clock_offset:0});await livePrivateTick(e,{id:'u',clock_offset:7*DAY});
 const provider=rows()[0].provider_id;db.prepare('INSERT INTO private_mail_receipts VALUES (?,?,?,?,?)').run('late',provider,'bounced',3,Date.now());
 await livePrivateTick(e,{id:'u',clock_offset:8*DAY});expect(job().released_at).toBe(null);expect(send).toHaveBeenCalledTimes(2);
});

it('isolates the live diagnostic from the owner and preserves existing rows on cleanup',async()=>{
 const original=JSON.stringify({job:job(),user:db.prepare('SELECT * FROM users WHERE id=?').get('u'),recipient:db.prepare('SELECT * FROM private_recipients WHERE id=?').get('r')});
 send.mockImplementation(async()=>{const id=crypto.randomUUID();db.prepare('INSERT INTO private_mail_receipts VALUES (?,?,?,?,?)').run(id,id,'bounced',3,Date.now());return Response.json({id});});
 await mailDiagnostic(e,'u','start');const blocked=await mailDiagnostic(e,'u','advance365');expect(blocked.job.released_at).toBe(null);expect(blocked.mails).toHaveLength(1);expect(blocked.mails[0].delivery_status).toBe('bounced');
 send.mockImplementation(async()=>{const id=crypto.randomUUID();db.prepare('INSERT INTO private_mail_receipts VALUES (?,?,?,?,?)').run(id,id,'delivered',2,Date.now());return Response.json({id});});
 await mailDiagnostic(e,'u','recover');await mailDiagnostic(e,'u','advance7');const released=await mailDiagnostic(e,'u','advance1');expect(released.job.released_at).not.toBe(null);
 await mailDiagnostic(e,'u','cleanup');
 expect(JSON.stringify({job:job(),user:db.prepare('SELECT * FROM users WHERE id=?').get('u'),recipient:db.prepare('SELECT * FROM private_recipients WHERE id=?').get('r')})).toBe(original);
 expect(db.prepare('SELECT COUNT(*) n FROM users').get().n).toBe(1);
});

it('keeps existing accounts opted out without changing encrypted jobs or passkeys',async()=>{
 const before=JSON.stringify({job:job(),r:db.prepare('SELECT * FROM private_recipients').all(),u:db.prepare('SELECT * FROM users').all()});
 expect((await prefs()).reflection_enabled).toBe(false);await tick();expect(send).not.toHaveBeenCalled();
 await save({reflection_enabled:true,checkin_enabled:true});
 expect(JSON.stringify({job:job(),r:db.prepare('SELECT * FROM private_recipients').all(),u:db.prepare('SELECT * FROM users').all()})).toBe(before);
});
it('sends independent recurring notices without a sharing job or recipients, once per due date',async()=>{
 db.exec('DELETE FROM private_jobs; DELETE FROM private_recipients');
 await save({reflection_enabled:true,reflection_days:1,reflection_months:0,checkin_enabled:true,checkin_days:1});
 vi.advanceTimersByTime(DAY);await tick();await tick();
 expect(rows().map(r=>r.kind)).toEqual(['reflection','checkin']);expect(send).toHaveBeenCalledTimes(2);
 const body=send.mock.calls.map(c=>c[1].body).join('');expect(body).toContain('/#versions');expect(body).toContain('/#settings');expect(body).not.toMatch(/PRIVATE_WILL|PRIVATE_KEY|attachments|token=/);
 vi.advanceTimersByTime(10*DAY);await tick();expect(send).toHaveBeenCalledTimes(4);
 expect((await prefs()).next_checkin_at).toBe(Date.now()+DAY);
});
it('preserves calendar month ends and local time across DST, plus unrelated schedules on edits',async()=>{
 vi.setSystemTime(new Date('2026-01-31T18:00:00Z'));
 await save({timezone:'America/Los_Angeles',reflection_enabled:true,checkin_enabled:true});
 expect((await prefs()).next_reflection_at).toBe(Date.parse('2026-02-28T18:00:00Z'));
 vi.setSystemTime(new Date('2026-02-28T18:00:00Z'));await tick();
 expect((await prefs()).next_reflection_at).toBe(Date.parse('2026-03-31T17:00:00Z'));
 await save({checkin_days:14});expect((await prefs()).next_reflection_at).toBe(Date.parse('2026-03-31T17:00:00Z'));
});
it('cancels a queued retry when reminders are disabled without touching a sharing snapshot',async()=>{
 await save({checkin_enabled:true,checkin_days:1});const before=JSON.stringify(job());
 send.mockResolvedValue(new Response('',{status:500}));vi.advanceTimersByTime(DAY);await tick();expect(rows()[0].status).toBe('pending');
 await save({checkin_enabled:false});vi.advanceTimersByTime(DAY);await tick();
 expect(send).toHaveBeenCalledTimes(1);expect(rows()[0].status).toBe('cancelled');expect(JSON.stringify(job())).toBe(before);
});
it('pauses bounced recurring mail until settings are explicitly saved again',async()=>{
 await save({checkin_enabled:true,checkin_days:1});vi.advanceTimersByTime(DAY);await tick();
 db.prepare('INSERT INTO private_mail_receipts VALUES (?,?,?,?,?)').run('bounce',rows()[0].provider_id,'bounced',3,Date.now());
 vi.advanceTimersByTime(DAY);await tick();expect(send).toHaveBeenCalledTimes(1);expect((await prefs()).paused).toEqual(['checkin']);
 await save({});expect((await prefs()).paused).toEqual([]);await tick();expect(send).toHaveBeenCalledTimes(1);
 vi.advanceTimersByTime(DAY);await tick();expect(send).toHaveBeenCalledTimes(2);
});
it('rejects stale revisions, invalid intervals, zones, and unapproved mail accounts',async()=>{
 const old=await prefs();await save({checkin_enabled:true});
 await expect(saveReminderPreferences(e,'u',old,Date.now())).rejects.toThrow('reminder_settings_changed');
 for(const v of [{checkin_days:0},{checkin_days:91},{reflection_days:366},{timezone:'invalid'},{reflection_months:2}])await expect(save(v)).rejects.toThrow('invalid_reminder_settings');
 await expect(saveReminderPreferences({...e,MAIL_TEST_RECIPIENTS:''},'u',await prefs(),Date.now())).rejects.toThrow('recipient_not_allowlisted');
});
it('deduplicates overlapping recurring scheduler runs',async()=>{
 // D1 batches are serialized transactions, including concurrent requests.
 let tail=Promise.resolve();const batch=e.DB.batch;
 e.DB.batch=ss=>{const result=tail.then(()=>batch(ss));tail=result.catch(()=>{});return result};
 await save({checkin_enabled:true,checkin_days:1});vi.advanceTimersByTime(DAY);
 await Promise.all([tick(),tick()]);expect(rows()).toHaveLength(1);expect(send).toHaveBeenCalledTimes(1);
});
it('does not rewind a schedule when cron advances while a settings save is in progress',async()=>{
 await save({checkin_enabled:true,checkin_days:1});const before=await prefs(),batch=e.DB.batch;
 e.DB.batch=async ss=>{db.prepare('UPDATE private_reminder_settings SET next_checkin_at=next_checkin_at+?').run(DAY);return batch(ss)};
 await expect(save({timezone:'UTC'})).rejects.toThrow('reminder_settings_changed');
 const after=await prefs();expect(after.revision).toBe(before.revision);expect(after.timezone).toBe(before.timezone);expect(after.next_checkin_at).toBe(before.next_checkin_at+DAY);
});

it('sends both owner previews without changing schedules, activity, jobs or passkeys',async()=>{
 await save({reflection_enabled:true,checkin_enabled:true});
 const snapshot=()=>JSON.stringify({prefs:db.prepare('SELECT * FROM private_reminder_settings').all(),users:db.prepare('SELECT * FROM users').all(),jobs:job(),recipients:db.prepare('SELECT * FROM private_recipients').all()});
 const before=snapshot();
 await previewReminder(e,'u','reflection');await previewReminder(e,'u','checkin');await previewReminder(e,'u','reflection');
 expect(send).toHaveBeenCalledTimes(2);expect(snapshot()).toBe(before);
 const payloads=send.mock.calls.map(c=>JSON.parse(c[1].body));
 expect(payloads.every(p=>p.to.length===1&&p.to[0]==='owner@example.com')).toBe(true);
 expect(payloads[0].text).toContain('/#versions');expect(payloads[1].text).toContain('/#settings');
 expect(JSON.stringify(payloads)).not.toMatch(/PRIVATE_|attachments/);
});
it('preview cannot target another recipient or dispatch an unrelated pending notice',async()=>{
 await (await mailInsert(e,'u',{kind:'warning',locale:'en',recipient:'owner@example.com'},'unrelated','job',job().activity_at)).run();
 await expect(previewReminder(e,'u','release')).rejects.toThrow('invalid_reminder_kind');
 await expect(previewReminder({...e,MAIL_TEST_RECIPIENTS:''},'u','checkin')).rejects.toThrow('recipient_not_allowlisted');
 await previewReminder(e,'u','reflection');
 expect(send).toHaveBeenCalledTimes(1);expect(rows().find(r=>r.id==='unrelated').status).toBe('pending');
 expect((await prefs()).revision).toBe(null);
});

it('blocks queued email and later sharing after recipient opt-out without changing keys or settings',async()=>{
 const {addressHash}=await import('../worker/mail-safety');
 await livePrivateTick(e,{id:'u',clock_offset:0});await livePrivateTick(e,{id:'u',clock_offset:7*DAY});
 const before=job(),recipient=db.prepare('SELECT * FROM private_recipients').get();
 db.prepare('INSERT INTO mail_suppressions VALUES (?,?,?)').run(await addressHash(e,'recipient@example.com'),'all',Date.now());
 await livePrivateTick(e,{id:'u',clock_offset:8*DAY});expect(job()).toEqual(before);expect(job().released_at).toBe(null);expect(db.prepare('SELECT * FROM private_recipients').get()).toEqual(recipient);
 expect(send).toHaveBeenCalledTimes(2);
});
it('budget exhaustion keeps a scheduled warning pending, starts no grace period and consumes no retry window',async()=>{
 const insert=db.prepare('INSERT INTO mail_budget_events VALUES (?,?,?,?,?)');for(let i=0;i<90;i++)insert.run('quota'+i,'scheduled','x'+i,'y'+i,Date.now());
 await livePrivateTick(e,{id:'u',clock_offset:0});expect(send).not.toHaveBeenCalled();expect(job().warning_at).toBe(null);expect(rows()[0].status).toBe('pending');expect(rows()[0].error).toBe('mail_budget_limited');expect(rows()[0].first_attempt).toBe(null);
 vi.advanceTimersByTime(DAY+1);await livePrivateTick(e,{id:'u',clock_offset:0});expect(send).toHaveBeenCalledTimes(1);expect(job().warning_at).not.toBe(null);
});
it('reserves final notification capacity before release, retaining the same sharing job when budget is full',async()=>{
 await livePrivateTick(e,{id:'u',clock_offset:0});await livePrivateTick(e,{id:'u',clock_offset:7*DAY});
 const before=job();const insert=db.prepare('INSERT INTO mail_budget_events VALUES (?,?,?,?,?)');for(let i=0;i<90;i++)insert.run('full'+i,'scheduled','x'+i,'y'+i,Date.now());
 await livePrivateTick(e,{id:'u',clock_offset:8*DAY});expect(job()).toEqual(before);expect(send).toHaveBeenCalledTimes(2);
});
it('turns matched bounce receipts into address suppression so changing jobs cannot bypass a bounce',async()=>{
 const {suppressFailedAddress,mailSuppressed}=await import('../worker/mail-safety');
 await livePrivateTick(e,{id:'u',clock_offset:0});const provider=rows()[0].provider_id;
 db.prepare('INSERT INTO private_mail_receipts VALUES (?,?,?,?,?)').run('bounce',provider,'bounced',3,Date.now());
 await suppressFailedAddress(e,provider);expect(await mailSuppressed(e,'owner@example.com','warning')).toBe(true);
 db.exec("UPDATE private_jobs SET id='new-job',warning_at=NULL");await livePrivateTick(e,{id:'u',clock_offset:0});expect(send).toHaveBeenCalledTimes(1);expect(job().warning_at).toBe(null);
});

it('opts into rereading only, keeps check-in date and delivery, rejects stale prompts',async()=>{
 await save({checkin_enabled:true,checkin_days:7});
 const before=await prefs(),delivery=job();
 vi.advanceTimersByTime(DAY);
 const input={revision:before.revision,reflection_days:180,reflection_months:6,checkin_enabled:false,timezone:'UTC'};
 const updated=await enableReflection(e,'u',input,Date.now());
 expect(updated).toMatchObject({reflection_enabled:true,reflection_months:6,checkin_enabled:true,next_checkin_at:before.next_checkin_at,timezone:before.timezone});
 expect(job()).toEqual(delivery);
 expect(send).not.toHaveBeenCalled();
 await expect(enableReflection(e,'u',input,Date.now())).rejects.toThrow('reminder_settings_changed');
 expect(await prefs()).toEqual(updated);
});
it('rejects invalid intervals and sends only the account list link when due',async()=>{
 const input={revision:null,reflection_days:1,reflection_months:0};
 await expect(enableReflection(e,'u',{...input,reflection_days:0},Date.now())).rejects.toThrow('invalid_reminder_settings');
 await enableReflection(e,'u',input,Date.now());
 await tick();expect(send).not.toHaveBeenCalled();
 vi.advanceTimersByTime(DAY);await tick();await tick();
 expect(send).toHaveBeenCalledTimes(1);
 expect(send.mock.calls[0][1].body).toContain('/#versions');
 expect((await prefs()).checkin_enabled).toBe(false);
});
