import {useEffect,useState} from 'react';
import {expireTrash} from './trash';
import {upgradeDrafts} from './draft-sync';
export type LocalWill={id:string;title:string;content:string;createdAt?:number;rootId?:string;parentId?:string};
export type RevisionDraft={groupId:string;sourceId:string;title:string;content:string;updatedAt:number;clock?:Record<string,number>;done?:boolean;device?:string};
export type WillLifecycle={id:string;changedAt:number;deletedAt?:number;purged?:boolean;recordIds?:string[]};
export type LocalWriting={title:string;content:string;records:LocalWill[];selected:string;draftSourceId?:string;draftUpdatedAt?:number;revisionDrafts?:RevisionDraft[];draftActorId?:string;lifecycle?:WillLifecycle[]};
export const emptyWriting=():LocalWriting=>({title:'',content:'',records:[],selected:''});
export const localKey=(userId:string)=>'iwill-private-pilot-v1:'+userId;
export function parseWriting(value:unknown):LocalWriting {
 const v=value as LocalWriting;
 const text=(s:unknown,max:number)=>typeof s==='string'&&s.length<=max;
 if(!v||!text(v.title,80)||!text(v.content,30000)||!Array.isArray(v.records)||v.records.length>1000||!text(v.selected,200))throw Error('invalid_backup');
 if(v.lifecycle!==undefined&&!Array.isArray(v.lifecycle))throw Error('invalid_lifecycle');
 const lifecycle=v.lifecycle?.map(t=>{
  if(!t||!text(t.id,200)||!t.id||!Number.isSafeInteger(t.changedAt)||t.changedAt<0||(t.deletedAt!==undefined&&(!Number.isSafeInteger(t.deletedAt)||t.deletedAt<0))||(t.purged!==undefined&&typeof t.purged!=='boolean')||(t.purged&&t.deletedAt===undefined))throw Error('invalid_lifecycle');
  if(t.recordIds!==undefined&&(!Array.isArray(t.recordIds)||t.recordIds.length>1000||t.recordIds.some(id=>!text(id,200)||!id)))throw Error('invalid_lifecycle');
  return {id:t.id,changedAt:t.changedAt,...(t.recordIds?{recordIds:[...new Set(t.recordIds)].sort()}:{}),...(t.deletedAt===undefined?{}:{deletedAt:t.deletedAt}),...(t.purged?{purged:true}:{})};
 });
 if(lifecycle&&(lifecycle.length>10000||new Set(lifecycle.map(t=>t.id)).size!==lifecycle.length))throw Error('invalid_lifecycle');
 const ids=new Set<string>();
 const records=v.records.map(r=>{
  if(!r||!text(r.id,200)||!r.id||ids.has(r.id)||!text(r.title,80)||!text(r.content,30000)||(r.createdAt!==undefined&&(!Number.isSafeInteger(r.createdAt)||r.createdAt<0)))throw Error('invalid_backup');
  if([r.rootId,r.parentId].some(id=>id!==undefined&&(!text(id,200)||!id)))throw Error('invalid_backup');
  ids.add(r.id);return {id:r.id,title:r.title,content:r.content,...(r.createdAt===undefined?{}:{createdAt:r.createdAt}),...(r.rootId?{rootId:r.rootId}:{}),...(r.parentId?{parentId:r.parentId}:{})};
 });
 if(v.draftSourceId!==undefined&&!text(v.draftSourceId,200))throw Error('invalid_backup');
 if(v.draftUpdatedAt!==undefined&&(!Number.isSafeInteger(v.draftUpdatedAt)||v.draftUpdatedAt<0))throw Error('invalid_backup');
 if(v.draftActorId!==undefined&&(!text(v.draftActorId,200)||!v.draftActorId))throw Error('invalid_actor');
 if(v.revisionDrafts!==undefined&&(!Array.isArray(v.revisionDrafts)||v.revisionDrafts.length>1000))throw Error('invalid_drafts');
 const revisionDrafts=v.revisionDrafts?.map(d=>{
  if(!d||!text(d.groupId,200)||!d.groupId||!text(d.sourceId,200)||!d.sourceId||!text(d.title,80)||!text(d.content,30000)||!Number.isSafeInteger(d.updatedAt)||d.updatedAt<0)throw Error('invalid_draft');
  if(d.clock!==undefined&&(!d.clock||typeof d.clock!=='object'||Array.isArray(d.clock)||Object.keys(d.clock).length>256||Object.entries(d.clock).some(([k,n])=>!k||k.length>200||!Number.isSafeInteger(n)||n<1)))throw Error('invalid_clock');
  if(d.done!==undefined&&typeof d.done!=='boolean')throw Error('invalid_draft');
  if(d.device!==undefined&&!text(d.device,80))throw Error('invalid_draft');
  return {groupId:d.groupId,sourceId:d.sourceId,title:d.title,content:d.content,updatedAt:d.updatedAt,...(d.clock?{clock:Object.fromEntries(Object.entries(d.clock).sort(([a],[b])=>a.localeCompare(b)))}:{}),...(d.done?{done:true}:{}),...(d.device?{device:d.device}:{})};
 });
 return {...(lifecycle?{lifecycle}:{}),...(v.draftActorId?{draftActorId:v.draftActorId}:{}),title:v.title,content:v.content,records,selected:ids.has(v.selected)?v.selected:'',
  ...(v.draftSourceId&&ids.has(v.draftSourceId)?{draftSourceId:v.draftSourceId}:{}),
  ...(revisionDrafts===undefined?{}:{revisionDrafts}),
  ...(v.draftUpdatedAt===undefined?{}:{draftUpdatedAt:v.draftUpdatedAt})};
}
/** Restore by merging; never replace a current draft or an existing saved will. */
export function mergeBackup(current:LocalWriting,incoming:LocalWriting,newId:()=>string):LocalWriting {
 const records=[...current.records];
 const remap=new Map<string,string>(),pending:LocalWill[]=[],used=new Set(records.map(r=>r.id));
 for(const r of incoming.records){
  const same=records.find(x=>x.title===r.title&&x.content===r.content);
  if(same){remap.set(r.id,same.id);continue;}
  const id=used.has(r.id)?newId():r.id;used.add(id);remap.set(r.id,id);pending.push(r);
 }
 for(const r of pending)records.push({...r,id:remap.get(r.id)!,
  ...(r.rootId?{rootId:remap.get(r.rootId)||r.rootId}:{}),
  ...(r.parentId?{parentId:remap.get(r.parentId)||r.parentId}:{})});
 if(incoming.content.trim()&&!records.some(r=>r.title===incoming.title&&r.content===incoming.content))records.push({id:newId(),title:incoming.title,content:incoming.content});
 for(const draft of incoming.revisionDrafts||[])if(!draft.done&&(draft.title.trim()||draft.content.trim())&&!records.some(r=>r.title===draft.title&&r.content===draft.content))records.push({id:newId(),title:draft.title,content:draft.content,createdAt:draft.updatedAt});
 if(records.length>1000)throw Error('too_many_records');
 return {...current,records};
}
export function useLocalWriting(userId:string|null){
 const key=userId?localKey(userId):null;
 const [snapshot,setSnapshot]=useState<{key:string|null;value:LocalWriting;raw:string|null;error:string}>({key:null,value:emptyWriting(),raw:null,error:''});
 const [changed,setChanged]=useState(false);
 useEffect(()=>{
  const load=()=>{try{let raw=key?localStorage.getItem(key):null;let value=raw?parseWriting(JSON.parse(raw)):emptyWriting();
   // Add identities without changing any existing text, keys or sharing choice.
   if(key&&value.revisionDrafts?.some(d=>!d.clock)){const upgraded={...value,revisionDrafts:upgradeDrafts(value.revisionDrafts)};const next=JSON.stringify(upgraded);try{localStorage.setItem(key,next);raw=next;value=upgraded;}catch{setSnapshot({key,value,raw,error:'storage_failed'});return;}}
   setSnapshot({key,value,raw,error:''});}catch{setSnapshot({key,value:emptyWriting(),raw:null,error:'storage_unreadable'});}};
  load();setChanged(false);
  const sync=(e:StorageEvent)=>{if(e.key===key)setChanged(true);};
  addEventListener('storage',sync);return()=>removeEventListener('storage',sync);
 },[key]);
 const ready=snapshot.key===key&&!!key;
 const store=(value:LocalWriting)=>{
  if(!ready||snapshot.error==='storage_unreadable'||changed)return false;
  try{
   if(localStorage.getItem(key!)!==snapshot.raw){setChanged(true);return false;}
   value={...value,...expireTrash({records:value.records,revisionDrafts:value.revisionDrafts||[],lifecycle:value.lifecycle})};
   const raw=JSON.stringify(parseWriting(value));localStorage.setItem(key!,raw);
   setSnapshot({key,value,raw,error:''});return true;
  }catch{setSnapshot(s=>({...s,value:{...s.value,title:value.title,content:value.content},error:'storage_failed'}));return false;}
 };
 useEffect(()=>{
  if(!snapshot.error)return;
  const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue='';};
  addEventListener('beforeunload',warn);return()=>removeEventListener('beforeunload',warn);
 },[snapshot.error]);
 return {userId,local:ready?snapshot.value:emptyWriting(),store,ready,error:changed?'storage_changed':snapshot.error};
}
export type LocalModel=ReturnType<typeof useLocalWriting>;
