import type {LocalWriting,LocalWill,WillLifecycle,RevisionDraft} from './local-store';
export const TRASH_DAYS=30,TRASH_MS=TRASH_DAYS*86400000;
export type LibraryState={records:LocalWill[];revisionDrafts:RevisionDraft[];lifecycle?:WillLifecycle[]};
export const groupId=(r:LocalWill)=>r.rootId||r.id;
export const activeRecords=(v:{records:LocalWill[];lifecycle?:WillLifecycle[]})=>v.records.filter(r=>!v.lifecycle?.some(t=>t.id===groupId(r)&&t.deletedAt!==undefined));
export function mergeLifecycle(a:WillLifecycle[]=[],b:WillLifecycle[]=[]){
 const map=new Map<string,WillLifecycle>();
 for(const t of [...a,...b]){const old=map.get(t.id);if(!old||t.changedAt>old.changedAt||(t.changedAt===old.changedAt&&(Number(!!t.purged)>Number(!!old.purged)||(t.deletedAt??-1)>(old.deletedAt??-1))))map.set(t.id,t);
  const chosen=map.get(t.id)!;if(old?.recordIds||t.recordIds)map.set(t.id,{...chosen,recordIds:[...new Set([...(old?.recordIds||[]),...(t.recordIds||[])])].sort()});}
 return [...map.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
/** Keep only an encrypted ID tombstone after expiry, so offline copies cannot resurrect text. */
export function expireTrash<T extends LibraryState>(v:T,now=Date.now()):T{
 const lifecycle=mergeLifecycle(v.lifecycle).map(t=>({...t,recordIds:[...new Set([...(t.recordIds||[]),...v.records.filter(r=>groupId(r)===t.id).map(r=>r.id)])].sort()})).map(t=>t.deletedAt!==undefined&&now>=t.deletedAt+TRASH_MS?{...t,purged:true}:t);
 const gone=new Set(lifecycle.filter(t=>t.purged).map(t=>t.id));
 return {...v,lifecycle,records:v.records.filter(r=>!gone.has(groupId(r))),revisionDrafts:v.revisionDrafts.filter(d=>!gone.has(d.groupId))};
}
export function moveGroup(v:LocalWriting,id:string,restore=false,now=Date.now()):LocalWriting{
 const current=expireTrash({...v,revisionDrafts:v.revisionDrafts||[]},now),old=current.lifecycle?.find(t=>t.id===id);
 if(restore&&(!old||old.purged||old.deletedAt===undefined))throw Error('trash_expired');
 if(!restore&&!activeRecords(current).some(r=>groupId(r)===id))throw Error('will_missing');
 const entry:WillLifecycle={id,recordIds:[...new Set([...(old?.recordIds||[]),...current.records.filter(r=>groupId(r)===id).map(r=>r.id)])].sort(),changedAt:Math.max(now,(old?.changedAt||0)+1),...(restore?{}:{deletedAt:now})};
 return {...current,lifecycle:current.lifecycle!.filter(t=>t.id!==id).concat(entry),selected:!restore&&current.records.some(r=>r.id===current.selected&&groupId(r)===id)?'':current.selected};
}

export const deletedSourceIds=(v:LibraryState)=>[...new Set((v.lifecycle||[]).filter(t=>t.deletedAt!==undefined).flatMap(t=>[t.id,...(t.recordIds||[]),...v.records.filter(r=>groupId(r)===t.id).map(r=>r.id)]))].sort();
