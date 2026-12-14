import {test,expect} from 'vitest';
import {activeDrafts,mergeDrafts,upgradeDrafts,completedClock} from '../src/private/draft-sync';
import {emptyWriting,parseWriting,type LocalWriting,type RevisionDraft} from '../src/private/local-store';
import {storeRevisionDraft,saveRevisionDraft} from '../src/private/revision-drafts';
import {encryptRecords,encryptLibrary,decryptLibrary,decryptRecords,libraryOf,mergeLibraries,wrapMaster,unwrapMaster} from '../src/private/owner-crypto';
import {bytes,b64} from '../src/private/crypto';
const original={id:'original',title:'Original',content:'Keep original',createdAt:1};
const device=(actor:string):LocalWriting=>({...emptyWriting(),draftActorId:actor,title:'Main draft',content:'Only on this device',selected:original.id,records:[original]});
const initial:RevisionDraft={groupId:original.id,sourceId:original.id,title:'Original',content:'First edit',updatedAt:2,clock:{}};
const head=(l:LocalWriting)=>activeDrafts(l.revisionDrafts,original.id)[0];
const edit=(l:LocalWriting,d:RevisionDraft,text:string,time=3)=>storeRevisionDraft(l,{...d,content:text,updatedAt:time});
test('sequential cross-device edits replace ancestors even when the second clock is behind',()=>{
 const a=edit(device('iphone'),initial,'iPhone',9000);
 const b={...device('mac'),revisionDrafts:a.revisionDrafts};
 const changed=edit(b,head(b),'Mac',10);
 expect(mergeDrafts(a.revisionDrafts,changed.revisionDrafts).map(d=>d.content)).toEqual(['Mac']);
});
test('concurrent edits converge without overwrites, independent of order and retries',()=>{
 const a=edit(device('iphone'),initial,'iPhone'),b=edit(device('mac'),initial,'Mac');
 const c=edit(device('third'),initial,'Third');
 const merged=mergeDrafts(a.revisionDrafts,b.revisionDrafts);
 expect(merged).toHaveLength(2);expect(mergeDrafts(b.revisionDrafts,a.revisionDrafts)).toEqual(merged);
 expect(mergeDrafts(merged,a.revisionDrafts)).toEqual(merged);
 expect(mergeDrafts(merged,c.revisionDrafts)).toEqual(mergeDrafts(a.revisionDrafts,mergeDrafts(b.revisionDrafts,c.revisionDrafts)));
 expect(JSON.stringify(mergeDrafts(merged,merged))).toBe(JSON.stringify(merged));
});
test('choosing another branch keeps this device’s previous branch',()=>{
 const a=edit(device('iphone'),initial,'iPhone'),b=edit(device('mac'),initial,'Mac');
 const combined={...a,revisionDrafts:mergeDrafts(a.revisionDrafts,b.revisionDrafts)};
 const next=edit(combined,head(b),'Continue Mac on iPhone');
 expect(activeDrafts(next.revisionDrafts,original.id).map(d=>d.content).sort()).toEqual(['Continue Mac on iPhone','iPhone']);
});
test('saving a branch preserves concurrent drafts, original records and delivery selection',()=>{
 const a=edit(device('iphone'),initial,'iPhone'),b=edit(device('mac'),initial,'Mac');
 const combined={...a,revisionDrafts:mergeDrafts(a.revisionDrafts,b.revisionDrafts)};
 const saved=saveRevisionDraft(combined,head(a),'revision',10,'Asia/Seoul','ko');
 expect(activeDrafts(saved.revisionDrafts,original.id).map(d=>d.content)).toEqual(['Mac']);
 expect(activeDrafts(mergeDrafts(saved.revisionDrafts,a.revisionDrafts),original.id).map(d=>d.content)).toEqual(['Mac']);
 expect(saved.records).toContainEqual(original);expect(saved.selected).toBe(original.id);
 expect(saved.title).toBe(a.title);expect(saved.content).toBe(a.content);
});
test('offline edits survive another device saving the previously shared draft',()=>{
 const a=edit(device('iphone'),initial,'Shared draft');
 const b={...device('mac'),revisionDrafts:a.revisionDrafts};
 const offline=edit(b,head(b),'Offline changes');
 const saved=saveRevisionDraft(a,head(a),'saved',4,'UTC','en');
 expect(activeDrafts(mergeDrafts(saved.revisionDrafts,offline.revisionDrafts),original.id).map(d=>d.content)).toEqual(['Offline changes']);
});
test('reopening after save and reverting edits do not resurrect old drafts',()=>{
 const a=edit(device('iphone'),initial,'Changed');
 const saved=saveRevisionDraft(a,head(a),'saved',4,'UTC','en');
 const next=edit(saved,{...initial,sourceId:'saved',clock:completedClock(saved.revisionDrafts,original.id)},'Next edit');
 expect(mergeDrafts(next.revisionDrafts,a.revisionDrafts)).toHaveLength(1);
 const reverted=storeRevisionDraft(next,{...head(next),title:saved.records[0].title,content:saved.records[0].content});
 expect(activeDrafts(mergeDrafts(reverted.revisionDrafts,next.revisionDrafts),original.id)).toEqual([]);
});
test('in-flight upload merges newer typing and remote changes without touching the main draft',async()=>{
 const a=edit(device('iphone'),initial,'Before upload'),b=edit(device('mac'),initial,'Remote');
 const uploading=await mergeLibraries(libraryOf(a),libraryOf(b));
 const typing=edit(a,head(a),'Typed during upload');
 const combined=await mergeLibraries(uploading,libraryOf(typing));
 expect(activeDrafts(combined.revisionDrafts,original.id).map(d=>d.content).sort()).toEqual(['Remote','Typed during upload']);
 expect(typing.content).toBe('Only on this device');
});
test('legacy local drafts get stable causal identity without changing text',()=>{
 const {clock,...old}=initial;const upgraded=upgradeDrafts([old]);
 expect(upgraded[0]).toMatchObject(old);expect(upgradeDrafts(upgraded)).toEqual(upgraded);
 expect(parseWriting({...emptyWriting(),revisionDrafts:upgraded}).revisionDrafts).toEqual(upgraded);
});
test('encrypted library includes drafts but excludes main draft and local device identity; existing keys still work',async()=>{
 const v={id:crypto.randomUUID(),userId:'owner',salt:b64(bytes(32))},master=bytes(32),prf=bytes(32),recovery=bytes(32);
 const local=edit(device('iphone'),initial,'Private unsaved revision');
 const pass=await wrapMaster(master,prf,v,'passkey'),backup=await wrapMaster(master,recovery,v,'recovery');
 const legacy=await encryptRecords(master,local.records,v);
 expect(await decryptLibrary(master,legacy,v)).toEqual({records:local.records,revisionDrafts:[]});
 const box=await encryptLibrary(master,libraryOf(local),v);
 const opened=await decryptLibrary(await unwrapMaster(pass,prf,v,'passkey'),box,v);
 expect(opened).toEqual(libraryOf(local));expect(JSON.stringify(opened)).not.toContain(local.content);
 expect(opened).not.toHaveProperty('draftActorId');expect(JSON.stringify(box)).not.toContain('Private unsaved revision');
 expect(await decryptLibrary(await unwrapMaster(backup,recovery,v,'recovery'),box,v)).toEqual(opened);
 await expect(decryptRecords(master,box,v)).rejects.toThrow();
 await expect(decryptLibrary(master,box,{...v,userId:'other'})).rejects.toThrow();
 await expect(encryptLibrary(master,{records:[],revisionDrafts:[{...initial,clock:undefined}]},v)).rejects.toThrow();
});
