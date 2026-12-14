import {describe,it,expect} from 'vitest';
import {emptyWriting,parseWriting,mergeBackup} from '../src/private/local-store';
import {revisionDraftFor,storeRevisionDraft,saveRevisionDraft} from '../src/private/revision-drafts';
const source={id:'original',title:'Original title',content:'Original body',createdAt:1};
const other={id:'other',title:'Another will',content:'Other body',createdAt:2};
const local={...emptyWriting(),title:'Unfinished main title',content:'Keep main writing',selected:'original',draftSourceId:'other',draftUpdatedAt:3,records:[source,other]};
const draft={groupId:source.id,sourceId:source.id,title:'',content:'Changed',updatedAt:4};
describe('isolated revision drafts',()=>{
 it('keeps the main writing, selection and records untouched and resumes after reload',()=>{
  const stored=storeRevisionDraft(local,draft),reloaded=parseWriting(JSON.parse(JSON.stringify(stored)));
  expect(reloaded).toMatchObject(local);expect(revisionDraftFor(reloaded,source)).toMatchObject(draft);
  expect(revisionDraftFor(reloaded,other)).toBeUndefined();
 });
 it('keeps completely cleared drafts and their source identity',()=>{
  const empty={...draft,content:''};const stored=parseWriting(storeRevisionDraft(local,empty));
  expect(revisionDraftFor(stored,source)).toMatchObject(empty);
  expect(()=>saveRevisionDraft(stored,empty,'new',5,'Asia/Seoul','ko')).toThrow();
 });
 it('keeps separate drafts for each group and resumes the group draft from any version',()=>{
  const second={...draft,groupId:other.id,sourceId:other.id,content:'Other edit'};
  const stored=storeRevisionDraft(storeRevisionDraft(local,draft),second);
  expect(stored.revisionDrafts).toHaveLength(2);
  expect(revisionDraftFor(stored,{...source,id:'later',rootId:source.id})).toMatchObject(draft);
 });
 it('saves a new immutable revision without changing main writing or automatic sharing selection',()=>{
  const stored=storeRevisionDraft(local,draft),saved=saveRevisionDraft(stored,revisionDraftFor(stored,source)!,'revision',5,'Asia/Seoul','en');
  expect(saved.records[0]).toMatchObject({id:'revision',rootId:source.id,parentId:source.id,content:'Changed'});
  expect(saved.records.slice(1)).toEqual(local.records);
  expect(saved.selected).toBe(local.selected);expect(saved.title).toBe(local.title);expect(saved.content).toBe(local.content);
  expect(saved.draftSourceId).toBe(local.draftSourceId);expect(saved.draftUpdatedAt).toBe(3);expect(revisionDraftFor(saved,source)).toBeUndefined();
 });
 it('removes the pending marker if edits are reverted, without touching another draft',()=>{
  const stored=storeRevisionDraft(local,draft);
  expect(revisionDraftFor(storeRevisionDraft(stored,{...revisionDraftFor(stored,source)!,title:source.title,content:source.content}),source)).toBeUndefined();
 });
 it('imports unsaved revision text without replacing current drafts',()=>{
  const current=storeRevisionDraft(local,draft);const incoming={...emptyWriting(),revisionDrafts:[{...draft,content:'Incoming draft'}]};
  const restored=mergeBackup(current,incoming,()=> 'imported');
  expect(restored.revisionDrafts).toEqual(current.revisionDrafts);
  expect(restored.records.find(r=>r.id==='imported')?.content).toBe('Incoming draft');
 });
 it('rejects malformed draft metadata and still accepts legacy data',()=>{
  expect(parseWriting(local)).toEqual(local);
  expect(()=>parseWriting({...local,revisionDrafts:[{...draft,updatedAt:-1}]})).toThrow();
  expect(()=>parseWriting({...local,revisionDrafts:[{...draft,clock:{actor:-1}}]})).toThrow();
 });
});
