import {describe,it,expect} from 'vitest';
import {sharingFingerprint,sharingUnchanged} from '../src/private/sharing-save';
const value={will:{id:'will-a',title:'Private title',content:'Private text'},recipients:[{id:'a',public_key:'key-a',verified_at:1},{id:'b',public_key:'key-b',verified_at:2}],days:90,grace:7};
describe('sharing save comparison',()=>{
 it('recognizes unchanged recipient order and ignores unrelated record metadata',async()=>{
  expect(await sharingFingerprint({...value,recipients:[...value.recipients].reverse()})).toBe(await sharingFingerprint(value));
 });
 it('detects every change requiring a new encrypted snapshot',async()=>{
  const saved=await sharingFingerprint(value);
  for(const next of [{...value,versionMode:'latest'},{...value,days:180},{...value,grace:14},{...value,will:{...value.will,id:'will-b'}},{...value,will:{...value.will,title:'Changed'}},{...value,will:{...value.will,content:'Changed'}},{...value,recipients:value.recipients.slice(1)},{...value,recipients:[{...value.recipients[0],public_key:'replacement'}]},{...value,recipients:[{...value.recipients[0],verified_at:null},value.recipients[1]]}])expect(await sharingFingerprint(next)).not.toBe(saved);
 });
 it('does not mark missing, stale, or unknown server snapshots as saved',()=>{
  const job={id:'job',inactivity_days:90,grace_days:7};
  expect(sharingUnchanged(job,90,7,'hash','hash')).toBe(true);
  expect(sharingUnchanged(null,90,7,'hash','hash')).toBe(false);
  expect(sharingUnchanged(job,180,7,'hash','hash')).toBe(false);
  expect(sharingUnchanged(job,90,7,'','')).toBe(false);
  expect(sharingUnchanged(job,90,7,'new','old')).toBe(false);
 });
});
