import {describe,it,expect} from 'vitest';
import {groupWills,revisionLineage} from '../src/private/will-groups';
import {emptyWriting,parseWriting,mergeBackup} from '../src/private/local-store';
import {bytes,b64} from '../src/private/crypto';
import {encryptRecords,decryptRecords,mergeRecords} from '../src/private/owner-crypto';
const original={id:'a',title:'Original',content:'Original words',createdAt:1};
const revision={id:'b',title:'Renamed',content:'New words',createdAt:3,...revisionLineage('b',original)};
describe('saved will groups',()=>{
 it('groups renamed revisions and branches from earlier saves with latest first',()=>{
  const branch={id:'c',title:'Branch',content:'Branch words',createdAt:4,...revisionLineage('c',original)};
  const groups=groupWills([original,revision,branch]);
  expect(groups).toEqual([{id:'a',latest:branch,previous:[revision,original]}]);
  expect(revisionLineage('d',revision)).toEqual({rootId:'a',parentId:'b'});
 });
 it('keeps independent and legacy same-title writing separate and does not mutate data',()=>{
  const another={...original,id:'other',createdAt:2};const input=[original,another,revision];
  expect(groupWills(input).map(g=>g.id)).toEqual(['a','other']);
  expect(input).toEqual([original,another,revision]);
  expect(revisionLineage('new')).toEqual({rootId:'new'});
 });
 it('works with a missing original, missing timestamps and identical timestamps',()=>{
  expect(groupWills([revision])[0].latest).toBe(revision);
  expect(groupWills([{...original,createdAt:undefined},revision])[0].previous[0].id).toBe('a');
  expect(groupWills([revision,{...original,createdAt:3}])[0].latest.id).toBe('b');
 });
 it('preserves lineage through parsing, encrypted sync and older clients',async()=>{
  const records=[original,revision];const v={id:'vault',userId:'user',salt:b64(bytes(32))},key=bytes(32);
  expect(parseWriting({...emptyWriting(),records}).records).toEqual(records);
  expect(await decryptRecords(key,await encryptRecords(key,records,v),v)).toEqual(records);
  const {rootId,parentId,...oldClient}=revision;
  expect(await mergeRecords(records,[oldClient])).toEqual(await mergeRecords([oldClient],records));
  expect((await mergeRecords(records,[oldClient])).find(r=>r.id==='b')).toEqual(revision);
 });
 it('remaps imported lineage when IDs collide without changing existing selection',()=>{
  const current={...emptyWriting(),selected:'a',records:[{...original,title:'Unrelated',content:'Keep'}]};let n=0;
  const merged=mergeBackup(current,{...emptyWriting(),records:[original,revision]},()=>`import-${++n}`);
  expect(merged.selected).toBe('a');expect(merged.records[0]).toEqual(current.records[0]);
  expect(merged.records.find(r=>r.id==='b')).toMatchObject({rootId:'import-1',parentId:'import-1'});
  expect(groupWills(merged.records)).toHaveLength(2);
 });
});
