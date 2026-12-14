import {it,expect} from 'vitest';
import {emptyWriting,parseWriting} from '../src/private/local-store';
import {activeRecords,moveGroup,expireTrash,TRASH_MS,deletedSourceIds} from '../src/private/trash';
import {mergeLibraries,libraryOf,encryptLibrary,decryptLibrary} from '../src/private/owner-crypto';
const stamp=Date.now();
const source=()=>({...emptyWriting(),records:[{id:'a',title:'Original',content:'SECRET',createdAt:1},{id:'b',rootId:'a',parentId:'a',title:'Revision',content:'SECRET2',createdAt:2},{id:'other',title:'Other',content:'KEEP'}],selected:'b',revisionDrafts:[{groupId:'a',sourceId:'b',title:'Draft',content:'SECRET3',updatedAt:3,clock:{mac:1}}]});
it('moves all saves together, preserves unrelated writing and restores within 30 days',()=>{
 const v=moveGroup(source(),'a',false,stamp);
 expect(activeRecords(v).map(r=>r.id)).toEqual(['other']);expect(v.selected).toBe('');
 expect(v.records).toHaveLength(3);expect(activeRecords(moveGroup(v,'a',true,stamp+1))).toHaveLength(3);
 expect(source().records).toHaveLength(3);
});
it('expired text and revision drafts cannot return from an offline copy',async()=>{
 const deleted=moveGroup(source(),'a',false,stamp-TRASH_MS);
 const expired=expireTrash({...deleted,revisionDrafts:deleted.revisionDrafts||[]},stamp);
 expect(expired.records.map(r=>r.id)).toEqual(['other']);expect(expired.revisionDrafts).toEqual([]);
 expect(()=>moveGroup(expired,'a',true,stamp)).toThrow('trash_expired');
 const merge=await mergeLibraries(libraryOf(expired),libraryOf(source()));
 expect(merge.records.map(r=>r.id)).toEqual(['other']);expect(merge.revisionDrafts).toEqual([]);
 expect(deletedSourceIds(merge)).toEqual(['a','b']);
});
it('deletion dominates stale edits, explicit restore converges in either order',async()=>{
 const deleted=moveGroup(source(),'a',false,stamp);
 const merged=await mergeLibraries(libraryOf(deleted),libraryOf(source()));
 expect(activeRecords(merged).map(r=>r.id)).toEqual(['other']);
 const restored=moveGroup(deleted,'a',true,stamp+10);
 const a=await mergeLibraries(libraryOf(deleted),libraryOf(restored)),b=await mergeLibraries(libraryOf(restored),libraryOf(deleted));
 expect(a).toEqual(b);expect(activeRecords(a)).toHaveLength(3);
});
it('encrypts trash with the library and validates metadata without altering legacy records',async()=>{
 const local=moveGroup(source(),'a',false,stamp);
 const context={id:crypto.randomUUID(),userId:'test-only',salt:btoa('s'.repeat(32))},key=crypto.getRandomValues(new Uint8Array(32));
 const box=await encryptLibrary(key,libraryOf(local),context);
 expect(JSON.stringify(box)).not.toContain('SECRET');
 expect(await decryptLibrary(key,box,context)).toEqual(libraryOf(local));
 expect(parseWriting(source()).records).toEqual(source().records);
 expect(()=>parseWriting({...local,lifecycle:[{id:'a',changedAt:1,purged:true}]})).toThrow();
});
it('a restore made before expiry survives a stale device that later expired its old trash',async()=>{
 const deleted=moveGroup(source(),'a',false,stamp-TRASH_MS);
 const restored=moveGroup(deleted,'a',true,stamp-1);
 const stale=expireTrash({...deleted,revisionDrafts:deleted.revisionDrafts||[]},stamp);
 const merged=await mergeLibraries(libraryOf(stale),libraryOf(restored));
 expect(activeRecords(merged)).toHaveLength(3);
});
