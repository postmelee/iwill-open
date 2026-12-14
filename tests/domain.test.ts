import {describe,it,expect} from 'vitest';
import {DAY,plan,validateSettings,type Schedule} from '../worker/domain';
import {encrypt,decrypt,hash,randomToken} from '../worker/crypto';
const base:Schedule={reflection_days:30,checkin_days:7,inactivity_days:90,grace_days:7,armed:1,version_id:'v1',version_mode:'fixed',next_reflection_at:30*DAY,next_checkin_at:7*DAY,warning_at:null,last_reminder_at:null,released_at:null};
describe('inactivity escalation',()=>{
 it('keeps reflection and check-in schedules independent of inactivity',()=>{
  expect(plan(base,29*DAY,30*DAY)).toEqual(['reflection','checkin']);
 });
 it('starts with a warning after a long outage, never immediate release',()=>{
  expect(plan(base,0,300*DAY)).toEqual(['reflection','checkin','warning']);
 });
 it('waits for the reminder even after the entire grace period elapsed',()=>{
  expect(plan({...base,warning_at:90*DAY},0,200*DAY)).toContain('reminder');
  expect(plan({...base,warning_at:90*DAY},0,200*DAY)).not.toContain('release');
 });
 it('waits at least one day after a delayed reminder',()=>{
  expect(plan({...base,warning_at:90*DAY,last_reminder_at:200*DAY},0,200*DAY)).not.toContain('release');
  expect(plan({...base,warning_at:90*DAY,last_reminder_at:200*DAY},0,201*DAY)).toContain('release');
 });
 it('stops escalation after activity or when disarmed',()=>{
  expect(plan({...base,warning_at:90*DAY,last_reminder_at:94*DAY},96*DAY,97*DAY)).not.toContain('release');
  expect(plan({...base,armed:0},0,300*DAY)).not.toContain('warning');
 });
 it('does not release twice or release a draft',()=>{
  expect(plan({...base,released_at:100*DAY},0,300*DAY)).not.toContain('release');
  expect(plan({...base,version_id:null},0,300*DAY)).not.toContain('warning');
 });
 it('allows latest saved version mode without a fixed pointer',()=>{
  expect(plan({...base,version_mode:'latest',version_id:null},0,90*DAY)).toContain('warning');
  expect(plan({...base,version_mode:'latest',version_id:null,warning_at:90*DAY,last_reminder_at:94*DAY},0,97*DAY)).toContain('release');
 });
 it('requires integer bounded intervals and inactivity longer than check-in',()=>{
  expect(validateSettings({...base})).toBe(true);
  expect(validateSettings({...base,inactivity_days:7})).toBe(false);
  expect(validateSettings({...base,reflection_days:0.5})).toBe(false);
  expect(validateSettings({...base,grace_days:0})).toBe(false);
 });
});
describe('private content',()=>{
 const secret=btoa(String.fromCharCode(...new Uint8Array(32).fill(7)));
 it('encrypts and authenticates content with randomized IVs',async()=>{
  const a=await encrypt('나의 기록',secret),b=await encrypt('나의 기록',secret);
  expect(a).not.toEqual(b);
  expect(a).not.toContain('나의 기록');
  expect(await decrypt(a,secret)).toBe('나의 기록');
  const [iv,cipher]=a.split('.');
  const broken=(cipher[0]==='A'?'B':'A')+cipher.slice(1);
  await expect(decrypt(`${iv}.${broken}`,secret)).rejects.toThrow();
 });
 it('stores only a digest of high-entropy tokens',async()=>{
  const t=randomToken();
  expect(t).toHaveLength(43);
  expect(await hash(t)).not.toEqual(t);
 });
});
